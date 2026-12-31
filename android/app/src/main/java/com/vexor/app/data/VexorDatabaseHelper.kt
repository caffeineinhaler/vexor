package com.vexor.app.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.vexor.app.model.AuditEntry
import com.vexor.app.model.ScanDirection
import com.vexor.app.model.ScanOutcome
import com.vexor.app.model.ScanRecord

/**
 * Local offline SQLite persistence for zero-cell RFID scan queues and compliance audit logs.
 */
class VexorDatabaseHelper(context: Context) : SQLiteOpenHelper(context, "vexor_edge.db", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS offline_scans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                time TEXT NOT NULL,
                tag TEXT NOT NULL,
                name TEXT NOT NULL,
                gate TEXT NOT NULL,
                direction TEXT NOT NULL,
                outcome TEXT NOT NULL,
                message TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                time TEXT NOT NULL,
                actor TEXT NOT NULL,
                type TEXT NOT NULL,
                action TEXT NOT NULL
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        db.execSQL("DROP TABLE IF EXISTS offline_scans")
        db.execSQL("DROP TABLE IF EXISTS audit_log")
        onCreate(db)
    }

    fun enqueueOfflineScan(scan: ScanRecord) {
        val cv = ContentValues().apply {
            put("time", scan.time)
            put("tag", scan.tag)
            put("name", scan.name)
            put("gate", scan.gate)
            put("direction", scan.direction.name)
            put("outcome", scan.outcome.name)
            put("message", scan.message)
        }
        writableDatabase.insert("offline_scans", null, cv)
    }

    fun countOfflineScans(): Int {
        readableDatabase.rawQuery("SELECT COUNT(*) FROM offline_scans", null).use { c ->
            return if (c.moveToFirst()) c.getInt(0) else 0
        }
    }

    fun drainOfflineScans(): List<ScanRecord> {
        val list = mutableListOf<ScanRecord>()
        readableDatabase.rawQuery(
            "SELECT time, tag, name, gate, direction, outcome, message FROM offline_scans ORDER BY id DESC",
            null
        ).use { c ->
            while (c.moveToNext()) {
                list.add(
                    ScanRecord(
                        time = c.getString(0),
                        tag = c.getString(1),
                        name = c.getString(2),
                        gate = c.getString(3),
                        direction = ScanDirection.valueOf(c.getString(4)),
                        outcome = ScanOutcome.valueOf(c.getString(5)),
                        message = c.getString(6),
                        queuedOffline = false
                    )
                )
            }
        }
        writableDatabase.delete("offline_scans", null, null)
        return list
    }

    fun insertAudit(entry: AuditEntry) {
        val cv = ContentValues().apply {
            put("time", entry.time)
            put("actor", entry.actor)
            put("type", entry.type)
            put("action", entry.action)
        }
        writableDatabase.insert("audit_log", null, cv)
    }

    fun recentAudit(limit: Int = 25): List<AuditEntry> {
        val list = mutableListOf<AuditEntry>()
        readableDatabase.rawQuery(
            "SELECT time, actor, type, action FROM audit_log ORDER BY id DESC LIMIT ?",
            arrayOf(limit.toString())
        ).use { c ->
            while (c.moveToNext()) {
                list.add(AuditEntry(c.getString(0), c.getString(1), c.getString(2), c.getString(3)))
            }
        }
        return list
    }
}
