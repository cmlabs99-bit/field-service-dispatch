using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FieldServiceDispatch.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddJobScheduling : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ScheduledEndUtc",
                table: "Jobs",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ScheduledStartUtc",
                table: "Jobs",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "TechnicianId",
                table: "Jobs",
                type: "integer",
                nullable: true);

            migrationBuilder.UpdateData(
                table: "Jobs",
                keyColumn: "Id",
                keyValue: 1,
                columns: new[] { "ScheduledEndUtc", "ScheduledStartUtc", "TechnicianId" },
                values: new object[] { null, null, null });

            migrationBuilder.UpdateData(
                table: "Jobs",
                keyColumn: "Id",
                keyValue: 2,
                columns: new[] { "ScheduledEndUtc", "ScheduledStartUtc", "TechnicianId" },
                values: new object[] { null, null, null });

            migrationBuilder.CreateIndex(
                name: "IX_Jobs_TechnicianId",
                table: "Jobs",
                column: "TechnicianId");

            migrationBuilder.AddForeignKey(
                name: "FK_Jobs_Technicians_TechnicianId",
                table: "Jobs",
                column: "TechnicianId",
                principalTable: "Technicians",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.Sql("""
                CREATE EXTENSION IF NOT EXISTS btree_gist;

                ALTER TABLE "Jobs"
                ADD CONSTRAINT jobs_complete_booking CHECK (
                    (
                        "TechnicianId" IS NULL
                        AND "ScheduledStartUtc" IS NULL
                        AND "ScheduledEndUtc" IS NULL
                    )
                    OR (
                        "TechnicianId" IS NOT NULL
                        AND "ScheduledStartUtc" IS NOT NULL
                        AND "ScheduledEndUtc" IS NOT NULL
                        AND "ScheduledStartUtc" < "ScheduledEndUtc"
                    )
                );

                ALTER TABLE "Jobs"
                ADD CONSTRAINT jobs_no_technician_overlap
                EXCLUDE USING gist (
                    "TechnicianId" WITH =,
                    tstzrange("ScheduledStartUtc", "ScheduledEndUtc", '[)') WITH &&
                )
                WHERE ("TechnicianId" IS NOT NULL);
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE "Jobs"
                DROP CONSTRAINT jobs_no_technician_overlap,
                DROP CONSTRAINT jobs_complete_booking;
                """);
            migrationBuilder.DropForeignKey(
                name: "FK_Jobs_Technicians_TechnicianId",
                table: "Jobs");

            migrationBuilder.DropIndex(
                name: "IX_Jobs_TechnicianId",
                table: "Jobs");

            migrationBuilder.DropColumn(
                name: "ScheduledEndUtc",
                table: "Jobs");

            migrationBuilder.DropColumn(
                name: "ScheduledStartUtc",
                table: "Jobs");

            migrationBuilder.DropColumn(
                name: "TechnicianId",
                table: "Jobs");
        }
    }
}
