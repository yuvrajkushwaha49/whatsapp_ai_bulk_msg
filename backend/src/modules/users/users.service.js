import bcrypt from 'bcryptjs';
import { executeQuery, isUsingFallback, getMemoryStore } from '../../database/db.js';

export async function listTeamMembers(businessId) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    return store.users
      .filter(u => u.business_id === Number(businessId))
      .map(({ password_hash, ...u }) => u);
  }

  return executeQuery(
    'SELECT id, name, email, role, is_email_verified, status, created_at FROM users WHERE business_id = ? ORDER BY created_at ASC',
    [businessId]
  );
}

export async function inviteMember(businessId, { name, email, role, password = 'TempPassword123!' }) {
  if (!['admin', 'marketer', 'agent'].includes(role)) {
    const error = new Error('Invalid role specified. Permitted roles: admin, marketer, agent');
    error.statusCode = 400;
    throw error;
  }

  const finalPassword = String(password || '').trim() || 'TempPassword123!';
  if (finalPassword.length < 6) {
    const error = new Error('Password must be at least 6 characters long');
    error.statusCode = 400;
    throw error;
  }

  if (isUsingFallback()) {
    const store = getMemoryStore();
    if (store.users.some(u => (u.email || '').toLowerCase() === String(email || '').trim().toLowerCase())) {
      const error = new Error('A user with this email address already exists');
      error.statusCode = 409;
      throw error;
    }
    const passwordHash = await bcrypt.hash(finalPassword, 10);
    const newUser = {
      id: store.users.length + 1,
      business_id: Number(businessId),
      name,
      email,
      password_hash: passwordHash,
      role,
      is_email_verified: 1,
      status: 'active',
      created_at: new Date()
    };
    store.users.push(newUser);
    return { id: newUser.id, name, email, role, status: 'active' };
  }

  const existing = await executeQuery('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (existing.length > 0) {
    const error = new Error('A user with this email address already exists');
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(finalPassword, 10);

  const result = await executeQuery(
    `INSERT INTO users (business_id, name, email, password_hash, role, is_email_verified, status)
     VALUES (?, ?, ?, ?, ?, TRUE, 'active')`,
    [businessId, name, email, passwordHash, role]
  );

  return { id: result.insertId, name, email, role, status: 'active' };
}

export async function updateMemberRole(businessId, targetUserId, newRole) {
  if (!['admin', 'marketer', 'agent'].includes(newRole)) {
    const error = new Error('Invalid role specified');
    error.statusCode = 400;
    throw error;
  }

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const user = store.users.find(u => u.id === Number(targetUserId) && u.business_id === Number(businessId));
    if (!user) throw new Error('User not found');
    if (user.role === 'owner') throw new Error('Cannot change role of workspace Owner');
    user.role = newRole;
    return { id: user.id, role: newRole };
  }

  await executeQuery(
    'UPDATE users SET role = ? WHERE id = ? AND business_id = ? AND role != "owner"',
    [newRole, targetUserId, businessId]
  );

  return { id: targetUserId, role: newRole };
}

export async function updateMember(businessId, targetUserId, { name, email, status, password }) {
  const numBizId = Number(businessId);
  const numUserId = Number(targetUserId);

  let nextPasswordHash = null;
  if (password !== undefined && String(password).trim().length > 0) {
    const cleanPass = String(password).trim();
    if (cleanPass.length < 6) {
      const error = new Error('Password must be at least 6 characters long');
      error.statusCode = 400;
      throw error;
    }
    nextPasswordHash = await bcrypt.hash(cleanPass, 10);
  }

  if (isUsingFallback()) {
    const store = getMemoryStore();
    const user = store.users.find(u => u.id === numUserId && u.business_id === numBizId);
    if (!user) {
      const error = new Error('User not found');
      error.statusCode = 404;
      throw error;
    }
    if (name !== undefined && name.trim()) user.name = name.trim();
    if (email !== undefined && email.trim()) user.email = email.trim();
    if (status !== undefined && ['active', 'inactive', 'suspended'].includes(status)) {
      user.status = status;
    }
    if (nextPasswordHash) user.password_hash = nextPasswordHash;
    const { password_hash, ...safe } = user;
    return safe;
  }

  const updates = [];
  const params = [];
  if (name !== undefined && name.trim()) {
    updates.push('name = ?');
    params.push(name.trim());
  }
  if (email !== undefined && email.trim()) {
    updates.push('email = ?');
    params.push(email.trim());
  }
  if (status !== undefined && ['active', 'inactive', 'suspended'].includes(status)) {
    updates.push('status = ?');
    params.push(status);
  }
  if (nextPasswordHash) {
    updates.push('password_hash = ?');
    params.push(nextPasswordHash);
  }

  if (updates.length > 0) {
    params.push(numUserId, numBizId);
    await executeQuery(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ? AND business_id = ?`,
      params
    );
  }

  const rows = await executeQuery(
    'SELECT id, name, email, role, is_email_verified, status, created_at FROM users WHERE id = ? AND business_id = ? LIMIT 1',
    [numUserId, numBizId]
  );
  return rows?.[0] || { id: numUserId, name, email, status };
}

export async function removeMember(businessId, targetUserId) {
  if (isUsingFallback()) {
    const store = getMemoryStore();
    const idx = store.users.findIndex(u => u.id === Number(targetUserId) && u.business_id === Number(businessId));
    if (idx !== -1) {
      if (store.users[idx].role === 'owner') throw new Error('Cannot remove workspace Owner');
      store.users.splice(idx, 1);
    }
    return { success: true };
  }

  await executeQuery('DELETE FROM users WHERE id = ? AND business_id = ? AND role != "owner"', [targetUserId, businessId]);
  return { success: true };
}

export default {
  listTeamMembers,
  inviteMember,
  updateMemberRole,
  removeMember
};
