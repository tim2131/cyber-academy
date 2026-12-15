declare global {
  namespace Express {
    interface Request {
      sandbox?: { id: string; lastSeenAt: Date; permanent: boolean }
      user?: { id: number; email: string; name: string; verified: boolean; role: 'student' | 'admin' }
    }
  }
}
export {}
