using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FieldServiceDispatch.Api.Migrations
{
    /// <inheritdoc />
    public partial class CorrectSampleJobStatuses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE "Jobs"
                SET "Status" = 'Unscheduled'
                WHERE "TechnicianId" IS NULL
                AND "ScheduledStartUtc" IS NULL
                AND "ScheduledEndUtc" IS NULL
                AND (
                    ("Id" = 1 AND "Status" = 'Scheduled')
                    OR ("Id" = 2 AND "Status" = 'Assigned')
                );
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                UPDATE "Jobs"
                SET "Status" = 'Unscheduled'
                WHERE "TechnicianId" IS NULL
                AND "ScheduledStartUtc" IS NULL
                AND "ScheduledEndUtc" IS NULL
                AND (
                    ("Id" = 1 AND "Status" = 'Scheduled')
                    OR ("Id" = 2 AND "Status" = 'Assigned')
                );
                """);
        }
    }
}
