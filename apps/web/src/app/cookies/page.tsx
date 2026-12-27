import Link from "next/link";
import { LegalLayout, LegalSection } from "@/components/LegalLayout";

export default function CookiesPage() {
  return (
    <LegalLayout
      title="Cookies & Browser Storage Policy"
      subtitle="Transparent disclosure of every cookie and local browser storage key MHAstry uses. We use strictly necessary session storage only — zero third-party ad tracking."
    >
      <LegalSection id="summary" title="1. Our Approach">
        <p>
          MHAstry does <strong>not</strong> run advertising cookies, cross-site behavioral trackers, or
          third-party data-broker pixels. We only store what is strictly necessary to authenticate your
          account securely and keep the platform working properly.
        </p>
      </LegalSection>

      <LegalSection id="exact-items" title="2. Strictly Necessary Cookies & Local Storage">
        <div className="overflow-x-auto rounded-2xl border border-[#DCE6F5]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFE] text-[#061A48]">
              <tr>
                <th className="px-4 py-2.5 font-bold">Name</th>
                <th className="px-4 py-2.5 font-bold">Storage Type</th>
                <th className="px-4 py-2.5 font-bold">Purpose</th>
                <th className="px-4 py-2.5 font-bold">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2FA]">
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-[#061A48]">sb-access-token</td>
                <td className="px-4 py-2.5">HttpOnly Cookie (SameSite=Lax, Secure in production)</td>
                <td className="px-4 py-2.5">Keeps your authenticated Student, Recruiter, or Admin session verified with the API.</td>
                <td className="px-4 py-2.5">Up to 12 hours or until sign-out</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold text-[#061A48]">mastry_access_token</td>
                <td className="px-4 py-2.5">Browser localStorage</td>
                <td className="px-4 py-2.5">Authorizes browser API requests alongside the session cookie; removed on sign-out.</td>
                <td className="px-4 py-2.5">Until sign-out or manually cleared</td>
              </tr>
            </tbody>
          </table>
        </div>
      </LegalSection>

      <LegalSection id="managing" title="3. How to Control or Clear Storage">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Signing out clears both the <code>sb-access-token</code> session cookie and <code>mastry_access_token</code> from localStorage.</li>
          <li>You may also clear cookies and site storage at any time through your browser&rsquo;s privacy settings. Note that disabling strictly necessary authentication storage will prevent access to protected Student, Recruiter, or AI routes.</li>
        </ul>
        <p>
          Questions about tracking or privacy? Visit our{" "}
          <Link href="/privacy" className="font-semibold text-[#075BCC] underline">Privacy Policy</Link> or{" "}
          <Link href="/grievance" className="font-semibold text-[#075BCC] underline">Grievance &amp; Requests</Link>.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
