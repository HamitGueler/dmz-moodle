using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DmzMoodle.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class KreiseUndMaterial : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CircleId",
                table: "Users",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "CircleStatus",
                table: "Users",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "Audience",
                table: "Courses",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "Circles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Name = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    Position = table.Column<int>(type: "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Circles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Materials",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SectionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Kind = table.Column<int>(type: "int", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Body = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Url = table.Column<string>(type: "nvarchar(2000)", maxLength: 2000, nullable: true),
                    StorageKey = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    FileName = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    ContentType = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: true),
                    Size = table.Column<long>(type: "bigint", nullable: true),
                    Position = table.Column<int>(type: "int", nullable: false),
                    CreatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false),
                    Version = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Materials", x => x.Id);
                    table.CheckConstraint("CK_Materials_Kind", "(\"Kind\" = 0 AND \"Body\" IS NOT NULL AND \"Url\" IS NULL AND \"StorageKey\" IS NULL) OR (\"Kind\" = 1 AND \"Url\" IS NOT NULL AND \"Body\" IS NULL AND \"StorageKey\" IS NULL) OR (\"Kind\" = 2 AND \"StorageKey\" IS NOT NULL AND \"FileName\" IS NOT NULL AND \"ContentType\" IS NOT NULL AND \"Size\" IS NOT NULL AND \"Body\" IS NULL AND \"Url\" IS NULL)");
                    table.ForeignKey(
                        name: "FK_Materials_Sections_SectionId",
                        column: x => x.SectionId,
                        principalTable: "Sections",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "CourseCircles",
                columns: table => new
                {
                    CourseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CircleId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CourseCircles", x => new { x.CourseId, x.CircleId });
                    table.ForeignKey(
                        name: "FK_CourseCircles_Circles_CircleId",
                        column: x => x.CircleId,
                        principalTable: "Circles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CourseCircles_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Users_CircleId_CircleStatus",
                table: "Users",
                columns: new[] { "CircleId", "CircleStatus" });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Users_Circle",
                table: "Users",
                sql: "(\"CircleId\" IS NULL AND \"CircleStatus\" = 0) OR (\"CircleId\" IS NOT NULL AND \"CircleStatus\" IN (1, 2))");

            migrationBuilder.CreateIndex(
                name: "IX_Courses_Audience",
                table: "Courses",
                column: "Audience");

            migrationBuilder.CreateIndex(
                name: "IX_Circles_Name",
                table: "Circles",
                column: "Name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CourseCircles_CircleId",
                table: "CourseCircles",
                column: "CircleId");

            migrationBuilder.CreateIndex(
                name: "IX_Materials_SectionId_Position",
                table: "Materials",
                columns: new[] { "SectionId", "Position" });

            migrationBuilder.CreateIndex(
                name: "IX_Materials_StorageKey",
                table: "Materials",
                column: "StorageKey");

            migrationBuilder.AddForeignKey(
                name: "FK_Users_Circles_CircleId",
                table: "Users",
                column: "CircleId",
                principalTable: "Circles",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Users_Circles_CircleId",
                table: "Users");

            migrationBuilder.DropTable(
                name: "CourseCircles");

            migrationBuilder.DropTable(
                name: "Materials");

            migrationBuilder.DropTable(
                name: "Circles");

            migrationBuilder.DropIndex(
                name: "IX_Users_CircleId_CircleStatus",
                table: "Users");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Users_Circle",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Courses_Audience",
                table: "Courses");

            migrationBuilder.DropColumn(
                name: "CircleId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "CircleStatus",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "Audience",
                table: "Courses");
        }
    }
}
