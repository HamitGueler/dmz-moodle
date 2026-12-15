using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DmzMoodle.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class QuizDateienUndBilder : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ImageId",
                table: "QuizQuestions",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FileContentType",
                table: "QuizAnswers",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FileKey",
                table: "QuizAnswers",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FileName",
                table: "QuizAnswers",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "FileSize",
                table: "QuizAnswers",
                type: "bigint",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "QuizImages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CourseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StorageKey = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    FileName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    ContentType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Size = table.Column<long>(type: "bigint", nullable: false),
                    CreatedById = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_QuizImages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_QuizImages_Courses_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Courses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_QuizQuestions_ImageId",
                table: "QuizQuestions",
                column: "ImageId");

            migrationBuilder.CreateIndex(
                name: "IX_QuizImages_CourseId",
                table: "QuizImages",
                column: "CourseId");

            migrationBuilder.AddForeignKey(
                name: "FK_QuizQuestions_QuizImages_ImageId",
                table: "QuizQuestions",
                column: "ImageId",
                principalTable: "QuizImages",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_QuizQuestions_QuizImages_ImageId",
                table: "QuizQuestions");

            migrationBuilder.DropTable(
                name: "QuizImages");

            migrationBuilder.DropIndex(
                name: "IX_QuizQuestions_ImageId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "ImageId",
                table: "QuizQuestions");

            migrationBuilder.DropColumn(
                name: "FileContentType",
                table: "QuizAnswers");

            migrationBuilder.DropColumn(
                name: "FileKey",
                table: "QuizAnswers");

            migrationBuilder.DropColumn(
                name: "FileName",
                table: "QuizAnswers");

            migrationBuilder.DropColumn(
                name: "FileSize",
                table: "QuizAnswers");
        }
    }
}
