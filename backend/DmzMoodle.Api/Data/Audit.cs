namespace DmzMoodle.Api.Data;

/// <summary>Schreibt Einträge ins Aktionsprotokoll; gespeichert wird mit dem nächsten SaveChanges.</summary>
public static class Audit
{
    public static void Add(AppDbContext db, TimeProvider time, Guid actorId, string action, string entityType, object entityId, string? note = null) =>
        db.AuditEntries.Add(new AuditEntry
        {
            At = time.GetUtcNow(),
            ActorId = actorId,
            Action = action,
            EntityType = entityType,
            EntityId = entityId.ToString() ?? string.Empty,
            Note = note,
        });
}
