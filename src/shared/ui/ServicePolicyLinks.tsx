import Link from "next/link";

export function ServicePolicyLinks() {
  return (
    <nav
      className="service-policy-links"
      aria-label="서비스 이용과 데이터 안내"
    >
      <Link href="/terms">서비스 이용 안내</Link>
      <Link href="/privacy">데이터 처리 안내</Link>
    </nav>
  );
}
