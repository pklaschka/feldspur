/**
 * Structures a UI test into small named steps so it reads like the handbook:
 *
 *   const id = await step("Einen Einsatz anlegen", async () => { … return id; });
 *
 * Prints the name at the start and puts it in front of the message if the step fails; nested steps appear as “Outer ›
 * Inner”. The return value passes values on to the following steps.
 */
const names: string[] = [];
const named = new WeakSet<Error>();

export async function ablauf<T>(name: string, run: () => Promise<T>): Promise<T> {
  names.push(name);
  console.log(`${"  ".repeat(names.length - 1)}— ${name}`);
  try {
    return await run();
  } catch (e) {
    if (e instanceof Error && !named.has(e)) {
      e.message = `${names.join(" › ")}: ${e.message}`;
      named.add(e);
    }
    throw e;
  } finally {
    names.pop();
  }
}
