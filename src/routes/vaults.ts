import { Router } from 'express'
import { db, updateAnalyticsSummary, initializeDatabase } from '../db/database.js'
import type { Vault, VaultStatusUpdate } from '../types/vault.js'

export const vaultsRouter = Router()
let dbInitialized = false

function ensureDbInitialized() {
  if (!dbInitialized) { initializeDatabase(); dbInitialized = true }
}

function rowToVault(row: Record<string, unknown>): Vault {
  return { id: row.id as string, creator: row.creator as string, amount: row.amount as string, startTimestamp: row.start_timestamp as string, endTimestamp: row.end_timestamp as string, successDestination: row.success_destination as string, failureDestination: row.failure_destination as string, status: row.status as Vault['status'], createdAt: row.created_at as string, updatedAt: row.updated_at as string }
}

vaultsRouter.get('/', (_req, res) => {
  ensureDbInitialized()
  try {
    const rows = db.prepare('SELECT * FROM vaults ORDER BY created_at DESC').all() as Record<string, unknown>[]
    res.json({ vaults: rows.map(rowToVault) })
  } catch (error) { res.status(500).json({ error: 'Failed to fetch vaults' }) }
})

vaultsRouter.post('/', (req, res) => {
  ensureDbInitialized()
  const { creator, amount, endTimestamp, successDestination, failureDestination } = req.body as Record<string, string>
  if (!creator || !amount || !endTimestamp || !successDestination || !failureDestination) {
    res.status(400).json({ error: 'Missing required fields' }); return
  }
  try {
    const id = `vault-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    const now = new Date().toISOString()
    const status: Vault['status'] = 'active'
    db.prepare(`INSERT INTO vaults (id, creator, amount, start_timestamp, end_timestamp, success_destination, failure_destination, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, creator, amount, now, endTimestamp, successDestination, failureDestination, status, now, now)
    updateAnalyticsSummary()
    res.status(201).json({ id, creator, amount, startTimestamp: now, endTimestamp, successDestination, failureDestination, status, createdAt: now, updatedAt: now })
  } catch (error) { res.status(500).json({ error: 'Failed to create vault' }) }
})

vaultsRouter.get('/:id', (req, res) => {
  ensureDbInitialized()
  try {
    const row = db.prepare('SELECT * FROM vaults WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined
    if (!row) { res.status(404).json({ error: 'Vault not found' }); return }
    res.json(rowToVault(row))
  } catch (error) { res.status(500).json({ error: 'Failed to fetch vault' }) }
})

vaultsRouter.patch('/:id', (req, res) => {
  ensureDbInitialized()
  const { status } = req.body as VaultStatusUpdate
  if (!status || !['active', 'completed', 'failed', 'cancelled'].includes(status)) {
    res.status(400).json({ error: 'Invalid status' }); return
  }
  try {
    const now = new Date().toISOString()
    const result = db.prepare('UPDATE vaults SET status = ?, updated_at = ? WHERE id = ?').run(status, now, req.params.id)
    if (result.changes === 0) { res.status(404).json({ error: 'Vault not found' }); return }
    updateAnalyticsSummary()
    const row = db.prepare('SELECT * FROM vaults WHERE id = ?').get(req.params.id) as Record<string, unknown>
    res.json(rowToVault(row))
  } catch (error) { res.status(500).json({ error: 'Failed to update vault' }) }
})

vaultsRouter.delete('/:id', (req, res) => {
  ensureDbInitialized()
  try {
    const result = db.prepare('DELETE FROM vaults WHERE id = ?').run(req.params.id)
    if (result.changes === 0) { res.status(404).json({ error: 'Vault not found' }); return }
    updateAnalyticsSummary()
    res.status(204).send()
  } catch (error) { res.status(500).json({ error: 'Failed to delete vault' }) }
})
