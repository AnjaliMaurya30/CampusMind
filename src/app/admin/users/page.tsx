import { revalidatePath } from "next/cache";

import { getUserDirectoryData } from "@/lib/admin-data";
import { requireAdminPageSession } from "@/lib/admin-auth";

const ALLOWED_ROLES = ["student", "admin", "moderator"] as const;

async function updateUserRoleAction(formData: FormData) {
  "use server";

  const userId = String(formData.get("user_id") ?? "").trim();
  const role = String(formData.get("role") ?? "").trim();

  if (!userId || !ALLOWED_ROLES.includes(role as (typeof ALLOWED_ROLES)[number])) {
    return;
  }

  const { supabase } = await requireAdminPageSession();
  await supabase
    .from("profiles")
    .update({ role, updated_at: new Date().toISOString() })
    .eq("id", userId);

  revalidatePath("/admin/users");
  revalidatePath("/admin");
}

type PageProps = {
  searchParams: Promise<{
    q?: string;
    semester?: string;
  }>;
};

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const { q = "", semester = "" } = await searchParams;
  const { user, supabase } = await requireAdminPageSession();

  const semesterFilter = Number(semester);
  let users: Awaited<ReturnType<typeof getUserDirectoryData>> = [];
  let loadError = "";

  try {
    users = await getUserDirectoryData(supabase, {
      query: q,
      semester:
        Number.isInteger(semesterFilter) && semesterFilter > 0 ? semesterFilter : undefined,
    });
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load users.";
  }

  const semesterOptions = [...new Set(users.map((item) => item.semester).filter(Boolean))]
    .map((value) => Number(value))
    .sort((a, b) => a - b);

  return (
    <div className="grid gap-6">
      <header className="cm-page-hero">
        <p className="cm-page-eyebrow">User management</p>
        <h1 className="text-3xl font-semibold text-slate-900">User Management</h1>
        <p className="mt-2 text-sm text-slate-600">
          Search users, filter by semester, and assign roles.
        </p>
      </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <form className="grid gap-3 md:grid-cols-[1fr_200px_auto]">
            <input
              name="q"
              defaultValue={q}
              placeholder="Search by name or email"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              name="semester"
              defaultValue={semester}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All semesters</option>
              {semesterOptions.map((value) => (
                <option key={value} value={value}>
                  Semester {value}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-full bg-[#0e6f62] px-5 py-2 text-sm font-semibold text-white"
            >
              Apply Filters
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          {loadError ? (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {loadError}
            </p>
          ) : null}
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Semester</th>
                  <th className="px-3 py-2">Field</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">XP</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td className="px-3 py-4 text-slate-500" colSpan={7}>
                      No users found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  users.map((entry) => (
                    <tr key={entry.id} className="border-b border-slate-100">
                      <td className="px-3 py-2 font-medium text-slate-900">{entry.name}</td>
                      <td className="px-3 py-2 text-slate-700">{entry.email || "-"}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {entry.semester ? `Semester ${entry.semester}` : "-"}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{entry.fieldOfStudy || "-"}</td>
                      <td className="px-3 py-2 text-slate-700">{entry.role}</td>
                      <td className="px-3 py-2 text-slate-700">{entry.xp}</td>
                      <td className="px-3 py-2">
                        {entry.id === user.id ? (
                          <span className="text-xs text-slate-500">Current user</span>
                        ) : (
                          <form action={updateUserRoleAction} className="flex items-center gap-2">
                            <input type="hidden" name="user_id" value={entry.id} />
                            <select
                              name="role"
                              defaultValue={entry.role}
                              className="rounded-md border border-slate-300 px-2 py-1 text-xs"
                            >
                              <option value="student">student</option>
                              <option value="moderator">moderator</option>
                              <option value="admin">admin</option>
                            </select>
                            <button
                              type="submit"
                              className="rounded-md bg-[#103c35] px-3 py-1 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
    </div>
  );
}
