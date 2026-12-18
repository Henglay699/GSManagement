using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class PermitStatus : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "PermitStatus",
                table: "Shipments",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            // A shipment that already had a permit date had its permit: keep its Permit stage done.
            migrationBuilder.Sql("""UPDATE "Shipments" SET "PermitStatus" = 'Approved' WHERE "PermitDate" IS NOT NULL;""");

            migrationBuilder.DropColumn(
                name: "PermitDate",
                table: "Shipments");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "PermitStatus",
                table: "Shipments");

            migrationBuilder.AddColumn<DateOnly>(
                name: "PermitDate",
                table: "Shipments",
                type: "date",
                nullable: true);
        }
    }
}
