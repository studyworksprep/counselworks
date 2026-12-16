import { SignIn } from "@clerk/nextjs";
import { clerkAuthAppearance } from "@/components/brand/clerk-appearance";

export default function SignInPage() {
  return <SignIn fallbackRedirectUrl="/dashboard" appearance={clerkAuthAppearance} />;
}
