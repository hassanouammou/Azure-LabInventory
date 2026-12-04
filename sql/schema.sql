CREATE TABLE dbo.Equipment (
    Id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Equipment PRIMARY KEY,
    Name NVARCHAR(80) NOT NULL,
    Category NVARCHAR(30) NOT NULL,
    SerialNumber NVARCHAR(40) NULL,
    Location NVARCHAR(40) NULL,
    Status VARCHAR(20) NOT NULL,
    Notes NVARCHAR(200) NULL,
    CreatedAt DATETIME2(3) NOT NULL
        CONSTRAINT DF_Equipment_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt DATETIME2(3) NOT NULL
        CONSTRAINT DF_Equipment_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_Equipment_Category
        CHECK (Category IN (N'Measurement', N'Computing', N'Optics', N'Chemistry', N'Safety', N'Other')),
    CONSTRAINT CK_Equipment_Status
        CHECK (Status IN ('available', 'in_use', 'maintenance', 'out'))
);
GO

CREATE TABLE dbo.EquipmentStatusHistory (
    Id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EquipmentStatusHistory PRIMARY KEY,
    EquipmentId INT NOT NULL,
    Status VARCHAR(20) NOT NULL,
    ChangedAt DATETIME2(3) NOT NULL
        CONSTRAINT DF_EquipmentStatusHistory_ChangedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_EquipmentStatusHistory_Equipment
        FOREIGN KEY (EquipmentId) REFERENCES dbo.Equipment(Id) ON DELETE CASCADE,
    CONSTRAINT CK_EquipmentStatusHistory_Status
        CHECK (Status IN ('available', 'in_use', 'maintenance', 'out'))
);
GO

CREATE INDEX IX_EquipmentStatusHistory_EquipmentId_ChangedAt
    ON dbo.EquipmentStatusHistory (EquipmentId, ChangedAt, Id);
GO
