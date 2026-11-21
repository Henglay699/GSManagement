using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class ShippingPlans : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Shipments_ClientId_Stage",
                table: "Shipments");

            migrationBuilder.DropIndex(
                name: "IX_Shipments_Stage",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "PortOfDischarge",
                table: "Shipments");

            migrationBuilder.RenameColumn(
                name: "Counterparty",
                table: "Shipments",
                newName: "ShipperName");

            migrationBuilder.RenameColumn(
                name: "SealNo",
                table: "ShipmentContainers",
                newName: "LinerSeal");

            migrationBuilder.AlterColumn<string>(
                name: "DeclarationNo",
                table: "Shipments",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "character varying(60)",
                oldMaxLength: 60,
                oldNullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ThcHblDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EtdPort",
                table: "Shipments",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "StuffingDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ThcHblNo",
                table: "Shipments",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ClearancePortId",
                table: "Shipments",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LoadType",
                table: "Shipments",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CoNumber",
                table: "Shipments",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsException",
                table: "Shipments",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ReceivedDocumentDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "AirCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ArriveFty",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "Ata",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "Atd",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "AuthorizeDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BrokerName",
                table: "Shipments",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "CheckInDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ClearedBy",
                table: "Shipments",
                type: "character varying(15)",
                maxLength: 15,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CoForm",
                table: "Shipments",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoStatus",
                table: "Shipments",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ConsigneeName",
                table: "Shipments",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "Crd",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "CutOffDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "CyCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DestinationCountry",
                table: "Shipments",
                type: "character varying(2)",
                maxLength: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "FlightNo",
                table: "Shipments",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ForwarderName",
                table: "Shipments",
                type: "character varying(120)",
                maxLength: 120,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Freight",
                table: "Shipments",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateOnly>(
                name: "HblDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Incoterm",
                table: "Shipments",
                type: "character varying(5)",
                maxLength: 5,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Material",
                table: "Shipments",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OriginCountry",
                table: "Shipments",
                type: "character varying(2)",
                maxLength: 2,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "PermitDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Quantity",
                table: "Shipments",
                type: "numeric(14,3)",
                precision: 14,
                scale: 3,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "QuantityUnit",
                table: "Shipments",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SiCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Status",
                table: "Shipments",
                type: "character varying(15)",
                maxLength: 15,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<decimal>(
                name: "ThcHblAmount",
                table: "Shipments",
                type: "numeric(16,2)",
                precision: 16,
                scale: 2,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "UpdatedAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: false,
                defaultValue: new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified));

            migrationBuilder.AddColumn<DateTime>(
                name: "VgmCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "VoyageNo",
                table: "Shipments",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CustomsSeal",
                table: "ShipmentContainers",
                type: "character varying(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TruckNo",
                table: "ShipmentContainers",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Description",
                table: "CargoInvoices",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "Cbm",
                table: "CargoInvoiceLines",
                type: "numeric(14,3)",
                precision: 14,
                scale: 3,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "Ctns",
                table: "CargoInvoiceLines",
                type: "numeric(14,3)",
                precision: 14,
                scale: 3,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<decimal>(
                name: "GrossWeightKg",
                table: "CargoInvoiceLines",
                type: "numeric(14,3)",
                precision: 14,
                scale: 3,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "Material",
                table: "CargoInvoiceLines",
                type: "character varying(80)",
                maxLength: 80,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "NetWeightKg",
                table: "CargoInvoiceLines",
                type: "numeric(14,3)",
                precision: 14,
                scale: 3,
                nullable: false,
                defaultValue: 0m);

            migrationBuilder.AddColumn<string>(
                name: "PoNo",
                table: "CargoInvoiceLines",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StyleNo",
                table: "CargoInvoiceLines",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            // Existing shipments: freight mode → freight method and shipping terms; a shipment's
            // party was its supplier (import) or buyer (export); packages → quantity; delivered → arrive FTY.
            migrationBuilder.Sql(@"
UPDATE ""Shipments"" SET
  ""Freight"" = CASE ""Mode"" WHEN 'Air' THEN 'Air' WHEN 'Land' THEN 'Road' ELSE 'Sea' END,
  ""LoadType"" = CASE ""Mode"" WHEN 'SeaLcl' THEN 'Lcl' WHEN 'Air' THEN 'None' ELSE 'Fcl' END,
  ""ClearedBy"" = 'GS',
  ""Quantity"" = ""Packages"",
  ""ArriveFty"" = CASE WHEN ""Direction"" = 'Import' THEN ""DeliveredOn"" END,
  ""ConsigneeName"" = CASE WHEN ""Direction"" = 'Export' THEN ""ShipperName"" END,
  ""ShipperName"" = CASE WHEN ""Direction"" = 'Export' THEN NULL ELSE ""ShipperName"" END,
  ""BookingNo"" = COALESCE(""BookingNo"", CASE WHEN ""Mode"" = 'Air' THEN ""MblNo"" END),
  ""Status"" = CASE ""Stage"" WHEN 'CANCELLED' THEN 'Cancelled' WHEN 'CLOSED' THEN 'Completed' ELSE 'Pending' END,
  ""UpdatedAt"" = ""CreatedAt"";
");

            migrationBuilder.DropColumn(
                name: "StageDueDate",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "PortOfLoading",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "PermitValidUntil",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "PermitNo",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "Packages",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "Mode",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "MblNo",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "DutyFree",
                table: "Shipments");

            migrationBuilder.DropColumn(
                name: "DeliveredOn",
                table: "Shipments");

            migrationBuilder.CreateIndex(
                name: "IX_Shipments_ClearancePortId",
                table: "Shipments",
                column: "ClearancePortId");

            migrationBuilder.CreateIndex(
                name: "IX_Shipments_ClientId_Status",
                table: "Shipments",
                columns: new[] { "ClientId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_Shipments_Direction_Status",
                table: "Shipments",
                columns: new[] { "Direction", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_Shipments_Eta",
                table: "Shipments",
                column: "Eta");

            migrationBuilder.CreateIndex(
                name: "IX_Shipments_Etd",
                table: "Shipments",
                column: "Etd");

            migrationBuilder.AddForeignKey(
                name: "FK_Shipments_CustomsPorts_ClearancePortId",
                table: "Shipments",
                column: "ClearancePortId",
                principalTable: "CustomsPorts",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // The Shipping Plans replace the hand-moved stages: there is no way back that keeps the data.
            throw new NotSupportedException("ShippingPlans can't be reverted; restore a database backup instead.");
        }
    }
}
