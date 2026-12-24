import type { Metadata } from 'next'
import { ResetPasswordForm } from '@/components/auth/reset-password-form'

export const metadata: Metadata = {
  title: 'Set Password',
  description: 'Set or reset your PrintFlow account password.',
}

export default function ResetPasswordPage() {
  return <ResetPasswordForm />
}
