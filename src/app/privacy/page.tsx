import PublicPage from "@/components/PublicPage";
export const metadata = { title: "Privacy" };
export default function Privacy() {
  return (
    <PublicPage>
      <article className="legal">
        <h1>Privacy</h1>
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
      </article>
    </PublicPage>
  );
}
