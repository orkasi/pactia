import PublicPage from "@/components/PublicPage";
export const metadata = { title: "Privacy & Terms" };
export default function Legal() {
  return (
    <PublicPage foot={false}>
      <article className="legal">
        <h1>Privacy &amp; Terms</h1>
        <p className="muted">Last updated 14 December 2026</p>
        <h2>What we keep</h2>
        <p>Your email and name, the deals you add, and the brands you add them for. When a brand signs, we keep the signer&apos;s name, email and the time they signed, so the signed copy stays valid.</p>
        <h2>Payments</h2>
        <p>Card payments run through Stripe. Pactia never sees or stores card numbers.</p>
        <h2>Cookies</h2>
        <p>One cookie keeps you logged in. There are no ads and no tracking.</p>
        <h2>Who sees your data</h2>
        <p>Only you, and the brand you send a link to. We don&apos;t sell or share it.</p>
        <h2>Deleting your data</h2>
        <p>Reply to any email from Pactia and we&apos;ll delete your account and everything in it.</p>
        <h2>Using Pactia</h2>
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
