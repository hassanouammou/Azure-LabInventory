PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS Equipment (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    Name TEXT NOT NULL CHECK (length(trim(Name)) BETWEEN 1 AND 80),
    Category TEXT NOT NULL CHECK (Category IN ('Measurement', 'Computing', 'Optics', 'Chemistry', 'Safety', 'Other')),
    SerialNumber TEXT CHECK (length(SerialNumber) <= 40),
    Location TEXT CHECK (length(Location) <= 40),
    Status TEXT NOT NULL CHECK (Status IN ('available', 'in_use', 'maintenance', 'out')),
    Notes TEXT CHECK (length(Notes) <= 200),
    CreatedAt INTEGER NOT NULL,
    UpdatedAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS EquipmentStatusHistory (
    Id INTEGER PRIMARY KEY AUTOINCREMENT,
    EquipmentId INTEGER NOT NULL REFERENCES Equipment(Id) ON DELETE CASCADE,
    Status TEXT NOT NULL CHECK (Status IN ('available', 'in_use', 'maintenance', 'out')),
    ChangedAt INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS IX_EquipmentStatusHistory_EquipmentId_ChangedAt
    ON EquipmentStatusHistory (EquipmentId, ChangedAt, Id);
