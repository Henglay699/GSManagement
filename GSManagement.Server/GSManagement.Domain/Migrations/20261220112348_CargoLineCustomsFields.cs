using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class CargoLineCustomsFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CustomsProcedure",
                table: "CargoInvoiceLines",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "HsDescription",
                table: "CargoInvoiceLines",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PackageType",
                table: "CargoInvoiceLines",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Remarks",
                table: "CargoInvoiceLines",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CustomsProcedure",
                table: "CargoInvoiceLines");

            migrationBuilder.DropColumn(
                name: "HsDescription",
                table: "CargoInvoiceLines");

            migrationBuilder.DropColumn(
                name: "PackageType",
                table: "CargoInvoiceLines");

            migrationBuilder.DropColumn(
                name: "Remarks",
                table: "CargoInvoiceLines");
        }
    }
}
