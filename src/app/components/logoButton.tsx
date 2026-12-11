import Link from "next/link";
import Image from "next/image";
import royalRollCallLogo from "../assets/logo.png";
import "../css/logo+login.css";

export default function LogoButton({
  href = "/",
  className = "",
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={`home-logo-button ${className}`.trim()} aria-label="Royal Roll Call Home">
      <Image
        src={royalRollCallLogo}
        alt="Royal Roll Call Logo"
        width={72}
        height={72}
        className="logo"
      />
    </Link>
  );
}
