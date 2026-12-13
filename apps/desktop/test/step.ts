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

export async function step<T>(name: string, action: () => Promise<T>): Promise<T> {
  names.push(name);
  console.log(`${"  ".repeat(names.length - 1)}— ${name}`);
  try {
    return await action();
  } catch (error) {
    if (error instanceof Error && !named.has(error)) {
      error.message = `${names.join(" › ")}: ${error.message}`;
      named.add(error);
    }
    throw error;
  } finally {
    names.pop();
  }
}
