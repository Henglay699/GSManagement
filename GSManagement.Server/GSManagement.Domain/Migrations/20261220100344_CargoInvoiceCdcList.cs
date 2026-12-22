using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class CargoInvoiceCdcList : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "CdcMasterListId",
                table: "CargoInvoices",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_CargoInvoices_CdcMasterListId",
                table: "CargoInvoices",
                column: "CdcMasterListId");

            migrationBuilder.AddForeignKey(
                name: "FK_CargoInvoices_CdcMasterLists_CdcMasterListId",
                table: "CargoInvoices",
                column: "CdcMasterListId",
                principalTable: "CdcMasterLists",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            // Invoices already saved draw on the list of their CDC items (one list per invoice).
            migrationBuilder.Sql("""
                UPDATE "CargoInvoices" ci SET "CdcMasterListId" = x."ListId"
                FROM (SELECT l."CargoInvoiceId", MIN(i."MasterListId") AS "ListId"
                      FROM "CargoInvoiceLines" l JOIN "CdcItems" i ON i."Id" = l."CdcItemId"
                      GROUP BY l."CargoInvoiceId"
                      HAVING COUNT(DISTINCT i."MasterListId") = 1) x
                WHERE x."CargoInvoiceId" = ci."Id";
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CargoInvoices_CdcMasterLists_CdcMasterListId",
                table: "CargoInvoices");

            migrationBuilder.DropIndex(
                name: "IX_CargoInvoices_CdcMasterListId",
                table: "CargoInvoices");

            migrationBuilder.DropColumn(
                name: "CdcMasterListId",
                table: "CargoInvoices");
        }
    }
}
