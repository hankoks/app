export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background bg-grid">
      <div className="absolute inset-0 bg-gradient-radial pointer-events-none" />
      {children}
    </div>
  );
}
