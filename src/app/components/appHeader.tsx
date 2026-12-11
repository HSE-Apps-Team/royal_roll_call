import Link from "next/link";
import Image from "next/image";
import "bootstrap-icons/font/bootstrap-icons.css";
import MobileNav from "./MobileNav";
import logo from "../assets/logo.png";
import "../css/shell.css";

export type AppHeaderLink = {
  label: string;
  href: string;
};

type AppHeaderProps = {
  links: AppHeaderLink[];
  logoHref?: string;
};

function SignInLink() {
  return (
    <Link href="/login" className="login-button">
      <i className="bi bi-box-arrow-in-right" aria-hidden="true" />
      Sign In
    </Link>
  );
}

// The public homepage's HSE blue bar: logo and name, section links and Sign In,
// a red and white stripe under it, and the MobileNav drawer on phones.
export default function AppHeader({ links, logoHref = "/" }: AppHeaderProps) {
  return (
    <>
      <header className="app-header app-header-blue">
        <div className="app-header-inner">
          <Link href={logoHref} className="app-header-brand">
            <Image src={logo} alt="" height={56} className="app-header-brand-logo" />
            Royal Roll Call
          </Link>

          <nav className="app-header-links" aria-label="Site">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="app-header-link">
                {link.label}
              </Link>
            ))}
          </nav>

          <SignInLink />
        </div>
      </header>

      {/* Phones: the same top bar and drawer as the signed-in pages */}
      <MobileNav
        items={links.map((link) => ({ label: link.label, href: link.href }))}
        user={null}
        logoHref={logoHref}
        footer={<SignInLink />}
        className="app-header-mobile"
      />

      <div className="app-header-stripe" aria-hidden="true" />
    </>
  );
}
