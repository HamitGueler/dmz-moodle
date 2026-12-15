using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DmzMoodle.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class ZielgruppeOhneGemeinschaft : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Zielgruppe „ganze Gemeinschaft“ (1) entfällt: solche Kurse gelten ab jetzt nur mit Kursschlüssel (0).
            migrationBuilder.Sql("UPDATE Courses SET Audience = 0 WHERE Audience = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Nicht umkehrbar: welche Kurse früher für alle waren, ist nicht mehr bekannt.
        }
    }
}
