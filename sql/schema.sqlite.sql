-- SQLite schema for Azure-LabInventory
-- Mirrors sql/schema.sql (Azure SQL) but adapted for SQLite.
-- Timestamps are stored as INTEGER Unix epoch milliseconds (UTC).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS Equipment (
    Id           INTEGER PRIMARY KEY AUTOINCREMENT,
    Name         TEXT    NOT NULL CHECK (length(Name) BETWEEN 1 AND 80),
    Category     TEXT    NOT NULL,
    SerialNumber TEXT    NULL CHECK (SerialNumber IS NULL OR length(SerialNumber) <= 40),
    Location     TEXT    NULL CHECK (Location IS NULL OR length(Location) <= 40),
    Status       TEXT    NOT NULL,
    Notes        TEXT    NULL CHECK (Notes IS NULL OR length(Notes) <= 200),
    CreatedAt    INTEGER NOT NULL
        DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
    UpdatedAt    INTEGER NOT NULL
        DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
    CONSTRAINT CK_Equipment_Category
        CHECK (Category IN ('Measurement', 'Computing', 'Optics', 'Chemistry', 'Safety', 'Other')),
    CONSTRAINT CK_Equipment_Status
        CHECK (Status IN ('available', 'in_use', 'maintenance', 'out'))
);

CREATE TABLE IF NOT EXISTS EquipmentStatusHistory (
    Id          INTEGER PRIMARY KEY AUTOINCREMENT,
    EquipmentId INTEGER NOT NULL,
    Status      TEXT    NOT NULL,
    ChangedAt   INTEGER NOT NULL
        DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
    CONSTRAINT FK_EquipmentStatusHistory_Equipment
        FOREIGN KEY (EquipmentId) REFERENCES Equipment (Id) ON DELETE CASCADE,
    CONSTRAINT CK_EquipmentStatusHistory_Status
        CHECK (Status IN ('available', 'in_use', 'maintenance', 'out'))
);

CREATE INDEX IF NOT EXISTS IX_EquipmentStatusHistory_EquipmentId_ChangedAt
    ON EquipmentStatusHistory (EquipmentId, ChangedAt, Id);

CREATE INDEX IF NOT EXISTS IX_Equipment_Category ON Equipment (Category);
CREATE INDEX IF NOT EXISTS IX_Equipment_Status   ON Equipment (Status);
