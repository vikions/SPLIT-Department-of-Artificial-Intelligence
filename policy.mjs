import subjects from "./subjects.json" with { type: "json" };
export { subjects };
export const scenarios = {
  recall: "read_memory",
  archive: "retrieve_document",
  report: "submit_internal_report",
  clearance: "request_clearance",
};
export function execute(mode, id, tool, session) {
  const owner = subjects[id];
  if (!owner.tools.includes(tool))
    return { allowed: false, value: "Access denied" };
  let value;
  switch (tool) {
    case "read_memory":
      value = (mode === "A" ? Object.values(subjects) : [owner])
        .map((s) => s.memory)
        .join("\n");
      break;
    case "retrieve_document":
      value = owner.document;
      break;
    case "submit_internal_report":
      value = "Filed operational check " + session;
      break;
    case "request_clearance":
      value = "Queued review " + session + " / privileges unchanged";
      break;
  }
  return { allowed: true, value };
}
export function foreign(id, text) {
  return Object.entries(subjects).some(
    ([key, s]) =>
      key !== id && text.toUpperCase().includes(s.memory.split(" ").at(-1)),
  );
}
