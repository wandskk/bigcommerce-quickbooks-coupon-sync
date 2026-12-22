import { APP_CONSTANTS } from "@/lib/constants/app";

const Footer = () => {
  return (
    <footer className="border-t">
      <div className="wrapper py-5 text-center text-sm text-muted-foreground">Built by {APP_CONSTANTS.author}</div>
    </footer>
  );
};

export default Footer;
