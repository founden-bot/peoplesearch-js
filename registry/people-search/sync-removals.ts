import { syncRemovals } from "peoplesearch/server";

/**
 * Run once a day (a cron route, a queue, a scheduled job). People who asked to be removed from the data are named by the
 * id you got when you opened them: delete or hide those people in your own records.
 */
export async function removeOptedOutPeople(lastRun: string | null, deletePeople: (ids: string[]) => Promise<void>) {
  const { checkedAt } = await syncRemovals({
    since: lastRun,
    onRemoved: (people) => deletePeople(people.map((person) => person.id)),
  });
  return checkedAt; // keep it, and pass it as lastRun tomorrow
}
