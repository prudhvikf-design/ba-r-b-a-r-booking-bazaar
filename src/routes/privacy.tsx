import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy policy — BaRbaR" },
      { name: "description", content: "How BaRbaR collects, uses and protects your information." },
    ],
  }),
  component: PrivacyPage,
});

// Required for the Google Play listing. The owner should review this text and add a support contact.
function PrivacyPage() {
  return (
    <article className="container-page max-w-3xl py-10 text-sm leading-relaxed">
      <h1 className="font-display text-4xl font-bold">Privacy policy</h1>
      <p className="mt-2 text-muted-foreground">Last updated 4 December 2026</p>

      <Section title="What we collect">
        <ul className="list-disc space-y-1 pl-5">
          <li>Account details: your name, email address and mobile number.</li>
          <li>Your mobile number is verified with a one-time SMS code sent through Google Firebase.</li>
          <li>Bookings: the salon, service, staff member, time, price and any note you add.</li>
          <li>Your city, and your approximate location only when you tap “Near me”. Location is used once to find nearby salons and is not stored.</li>
          <li>For salon owners: salon address, contact number, services, prices, team and opening hours.</li>
        </ul>
      </Section>

      <Section title="How we use it">
        <p>
          To create your account, show salons near you, make and manage bookings, and let the salon you book with see your
          name, mobile number and the services you asked for. Administrators use it to approve salons and keep the service safe.
          We do not sell your data.
        </p>
      </Section>

      <Section title="Who we share it with">
        <ul className="list-disc space-y-1 pl-5">
          <li>The salon you book with (name, mobile number, booking details).</li>
          <li>Service providers that run BaRbaR: our hosting and database provider, Google Firebase for SMS codes, and OpenStreetMap for turning your location into a city.</li>
          <li>Authorities, if the law requires it.</li>
        </ul>
      </Section>

      <Section title="Payments">
        <p>Payment is made at the salon. If online payment is added, card and UPI details are handled by the payment provider, never stored by BaRbaR.</p>
      </Section>

      <Section title="Keeping and deleting your data">
        <p>
          We keep your account while it is active. You can update your details on your <Link to="/profile" className="text-primary hover:underline">profile</Link>.
          To delete your account and its data, contact BaRbaR support using the email shown on our Google Play listing; we delete it within 30 days,
          except records we must keep by law.
        </p>
      </Section>

      <Section title="Security">
        <p>Data is sent over HTTPS, access is limited by role, and every booking change is checked on the server.</p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2 font-display text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
