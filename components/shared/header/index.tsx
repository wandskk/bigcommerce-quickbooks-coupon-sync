import Link from "next/link";
import Logo from "@/components/shared/logo";
import { Badge } from "@/components/ui/badge";
import { APP_CONSTANTS } from "@/lib/constants/app";

const Header = () => {
  return (
    <header className="border-b bg-card">
      <div className="wrapper flex items-center justify-between py-4">
        <Link href="/" className="flex items-center gap-3 text-lg font-semibold">
          <Logo />
          {APP_CONSTANTS.name}
        </Link>
        <Badge>Demo data</Badge>
      </div>
    </header>
  );
};

export default Header;
