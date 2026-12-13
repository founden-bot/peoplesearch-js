// Express route: enrich inbound B2B signups with LinkedIn + verified profile data
import express from "express";
import { PeopleSearchClient, PeopleSearchError } from "peoplesearch";

const app = express();
app.use(express.json());
const ps = new PeopleSearchClient({ apiKey: process.env.PEOPLESEARCH_API_KEY });

app.post("/api/enrich-lead", async (req, res) => {
  const { firstname, lastname, companyOrDomain, email } = req.body || {};
  try {
    if (email) {
      const [verification, person] = await Promise.all([
        ps.verifyEmail(email),
        ps.reverseEmailLookup(email),
      ]);
      return res.json({ ok: true, verification, person });
    }
    if (firstname && lastname && companyOrDomain) {
      const found = await ps.findWorkEmail({ firstname, lastname, companyOrDomain });
      return res.json({ ok: true, found });
    }
    return res.status(400).json({ ok: false, error: "Provide email or firstname + lastname + companyOrDomain." });
  } catch (err) {
    if (err instanceof PeopleSearchError) {
      return res.status(err.statusCode || 502).json({ ok: false, error: err.message });
    }
    return res.status(500).json({ ok: false, error: "Unexpected error" });
  }
});

if (process.env.START_SERVER === "1") {
  app.listen(3001, () => console.log("Listening on :3001"));
}
export default app;
