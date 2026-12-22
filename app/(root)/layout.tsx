import Footer from "@/components/footer";
import Header from "@/components/shared/header";

export default function MainLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="wrapper flex-1 py-8">{children}</main>
      <Footer />
    </div>
  );
}
