export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] relative overflow-x-hidden bg-background">
      <div className="relative z-10 flex flex-col min-h-[100dvh]">
        {children}
      </div>
    </div>
  );
}
