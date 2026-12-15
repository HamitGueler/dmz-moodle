using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DmzMoodle.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class QuizOptionen : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_QuizSubmissions_QuizId_UserId",
                table: "QuizSubmissions");

            migrationBuilder.AddColumn<int>(
                name: "MaxAttempts",
                table: "Quizzes",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "PassPercent",
                table: "Quizzes",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "ResultAfterDue",
                table: "Quizzes",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "ShuffleQuestions",
                table: "Quizzes",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "TimeLimitMinutes",
                table: "Quizzes",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Attempt",
                table: "QuizSubmissions",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "QuizStarts",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    QuizId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Attempt = table.Column<int>(type: "int", nullable: false),
                    StartedAt = table.Column<DateTimeOffset>(type: "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_QuizStarts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_QuizStarts_Quizzes_QuizId",
                        column: x => x.QuizId,
                        principalTable: "Quizzes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_QuizStarts_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id");
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_Quizzes_Options",
                table: "Quizzes",
                sql: "\"MaxAttempts\" BETWEEN 1 AND 5 AND (\"TimeLimitMinutes\" IS NULL OR \"TimeLimitMinutes\" BETWEEN 1 AND 300) AND (\"PassPercent\" IS NULL OR \"PassPercent\" BETWEEN 1 AND 100)");

            migrationBuilder.CreateIndex(
                name: "IX_QuizSubmissions_QuizId_UserId_Attempt",
                table: "QuizSubmissions",
                columns: new[] { "QuizId", "UserId", "Attempt" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_QuizStarts_QuizId_UserId_Attempt",
                table: "QuizStarts",
                columns: new[] { "QuizId", "UserId", "Attempt" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_QuizStarts_UserId",
                table: "QuizStarts",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "QuizStarts");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Quizzes_Options",
                table: "Quizzes");

            migrationBuilder.DropIndex(
                name: "IX_QuizSubmissions_QuizId_UserId_Attempt",
                table: "QuizSubmissions");

            migrationBuilder.DropColumn(
                name: "MaxAttempts",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "PassPercent",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "ResultAfterDue",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "ShuffleQuestions",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "TimeLimitMinutes",
                table: "Quizzes");

            migrationBuilder.DropColumn(
                name: "Attempt",
                table: "QuizSubmissions");

            migrationBuilder.CreateIndex(
                name: "IX_QuizSubmissions_QuizId_UserId",
                table: "QuizSubmissions",
                columns: new[] { "QuizId", "UserId" },
                unique: true);
        }
    }
}
