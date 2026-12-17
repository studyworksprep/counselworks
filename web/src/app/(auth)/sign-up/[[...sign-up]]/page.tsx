import { SignUp } from "@clerk/nextjs";
import { clerkAuthAppearance } from "@/components/brand/clerk-appearance";

export default function SignUpPage() {
  return <SignUp fallbackRedirectUrl="/dashboard" appearance={clerkAuthAppearance} />;
}
