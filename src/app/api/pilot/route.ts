import { fail, ok } from "@/lib/api";
import { addPilotLead, generateId, getPilotLeadCount } from "@/lib/db";

export async function GET() {
  const count = await getPilotLeadCount();
  return ok({ count });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim();
    const campus = String(body.campus ?? "").trim();
    const program = String(body.program ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (!name || !email || !campus || !program) {
      return fail("Please fill all required pilot signup fields.");
    }

    const lead = {
      id: generateId("lead"),
      name,
      email,
      campus,
      program,
      message,
      createdAt: new Date().toISOString(),
    };

    await addPilotLead(lead);

    return ok({ lead }, { status: 201 });
  } catch {
    return fail("Could not save pilot signup.", 500);
  }
}
