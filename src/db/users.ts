import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, name?: string) {
  try {
    const safeEmail = email || `${uid}@user.local`;
    const derivedName = (name && name.trim()) || safeEmail.split('@')[0] || 'Learner';

    const result = await db
      .insert(users)
      .values({
        uid,
        email: safeEmail,
        name: derivedName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: safeEmail,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Failed to sync user record:', error);
    throw new Error('Database user synchronization failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function updateUserName(userId: number, name: string) {
  try {
    const result = await db
      .update(users)
      .set({ name })
      .where(eq(users.id, userId))
      .returning();

    return result[0] ?? null;
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw new Error('Failed to update user profile. Please try again later.', {
      cause: error,
    });
  }
}
