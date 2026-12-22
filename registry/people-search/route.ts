import { createPeopleSearchHandler } from "peoplesearch/server";

// The key stays here, on your server. Without PEOPLESEARCH_API_KEY this answers with invented sample people while you
// build. A free key (10 credits, no card): https://peoplesearch.im/developers#api-keys
export const POST = createPeopleSearchHandler({
  // Runs before every call and before anything is spent. Return who is asking, or null to refuse.
  authorize: async () => {
    if (process.env.NODE_ENV === "development") return { customerId: "development" };
    // Your own sign-in goes here, for example:
    //   const session = await auth();
    //   return session ? { customerId: session.user.companyId, credits: session.user.lookupsLeft } : null;
    return null;
  },
  // 1 credit for each person opened, 1 more when their work email is found. Count it against the customer.
  onUsage: async ({ customerId, credits }) => {
    console.log(`people search: ${customerId} used ${credits}`);
  },
});
