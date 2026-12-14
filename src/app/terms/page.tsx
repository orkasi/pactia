import PublicPage from "@/components/PublicPage";
export const metadata = { title: "Terms" };
export default function Terms() {
  return (
    <PublicPage>
      <article className="legal">
        <h1>Terms</h1>
        <p className="muted">Last updated 14 December 2026</p>
        <h2>The service</h2>
        <p>Pactia helps creators agree usage rights with brands and keep track of them. The agreement is between you and the brand. Pactia is not a party to it and doesn&apos;t give legal advice.</p>
        <h2>Your account</h2>
        <p>Keep your login to yourself. You&apos;re responsible for the deals you add and the links you send.</p>
        <h2>Plans</h2>
        <p>The free plan covers 3 deals. Pro is $9 a month or $60 a year, and you can cancel any time. Cancelling stops the next charge.</p>
        <h2>Fair use</h2>
        <p>Don&apos;t use Pactia to send spam or anything illegal. We may close accounts that do.</p>
        <h2>Changes</h2>
        <p>If these terms change, we&apos;ll update the date above and email you about anything important.</p>
      </article>
    </PublicPage>
  );
}
