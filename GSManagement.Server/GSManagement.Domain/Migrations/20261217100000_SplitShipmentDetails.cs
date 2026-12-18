using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <summary>
    /// Splits the direction-only columns out of "Shipments" into two 1:1 tables:
    /// "ShipmentImportDetails" (one row per import) and "ShipmentExportDetails" (one row per export),
    /// both keyed by "ShipmentId". Existing rows are copied across by Direction before the old
    /// columns are dropped; Down puts them back.
    /// </summary>
    public partial class SplitShipmentDetails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ShipmentImportDetails",
                columns: table => new
                {
                    ShipmentId = table.Column<int>(type: "integer", nullable: false),
                    OriginCountry = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: true),
                    Ata = table.Column<DateOnly?>(type: "date", nullable: true),
                    ArriveFty = table.Column<DateOnly?>(type: "date", nullable: true),
                    DoDate = table.Column<DateOnly?>(type: "date", nullable: true),
                    PermitStatus = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: true),
                    AuthorizeDate = table.Column<DateOnly?>(type: "date", nullable: true),
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShipmentImportDetails", x => x.ShipmentId);
                    table.ForeignKey(
                        name: "FK_ShipmentImportDetails_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ShipmentExportDetails",
                columns: table => new
                {
                    ShipmentId = table.Column<int>(type: "integer", nullable: false),
                    DestinationCountry = table.Column<string>(type: "character varying(2)", maxLength: 2, nullable: true),
                    EtdPort = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    Crd = table.Column<DateOnly?>(type: "date", nullable: true),
                    Etd = table.Column<DateOnly?>(type: "date", nullable: true),
                    Atd = table.Column<DateOnly?>(type: "date", nullable: true),
                    CheckInDate = table.Column<DateOnly?>(type: "date", nullable: true),
                    CutOffDate = table.Column<DateOnly?>(type: "date", nullable: true),
                    AirCutoffAt = table.Column<DateTime?>(type: "timestamp with time zone", nullable: true),
                    CyCutoffAt = table.Column<DateTime?>(type: "timestamp with time zone", nullable: true),
                    SiCutoffAt = table.Column<DateTime?>(type: "timestamp with time zone", nullable: true),
                    VgmCutoffAt = table.Column<DateTime?>(type: "timestamp with time zone", nullable: true),
                    StuffingDate = table.Column<DateOnly?>(type: "date", nullable: true),
                    CoForm = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                    CoNumber = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: true),
                    CoStatus = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: true),
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShipmentExportDetails", x => x.ShipmentId);
                    table.ForeignKey(
                        name: "FK_ShipmentExportDetails_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ShipmentExportDetails_Etd",
                table: "ShipmentExportDetails",
                column: "Etd");

            // Copy every existing shipment's direction-only values into its detail row.
            migrationBuilder.Sql("""
                INSERT INTO "ShipmentImportDetails" ("ShipmentId", "OriginCountry", "Ata", "ArriveFty", "DoDate", "PermitStatus", "AuthorizeDate")
                SELECT "Id", "OriginCountry", "Ata", "ArriveFty", "DoDate", "PermitStatus", "AuthorizeDate"
                FROM "Shipments" WHERE "Direction" = 'Import';
                """);
            migrationBuilder.Sql("""
                INSERT INTO "ShipmentExportDetails" ("ShipmentId", "DestinationCountry", "EtdPort", "Crd", "Etd", "Atd", "CheckInDate", "CutOffDate", "AirCutoffAt", "CyCutoffAt", "SiCutoffAt", "VgmCutoffAt", "StuffingDate", "CoForm", "CoNumber", "CoStatus")
                SELECT "Id", "DestinationCountry", "EtdPort", "Crd", "Etd", "Atd", "CheckInDate", "CutOffDate", "AirCutoffAt", "CyCutoffAt", "SiCutoffAt", "VgmCutoffAt", "StuffingDate", "CoForm", "CoNumber", "CoStatus"
                FROM "Shipments" WHERE "Direction" = 'Export';
                """);

            migrationBuilder.DropIndex(
                name: "IX_Shipments_Etd",
                table: "Shipments");

            migrationBuilder.DropColumn(name: "OriginCountry", table: "Shipments");
            migrationBuilder.DropColumn(name: "Ata", table: "Shipments");
            migrationBuilder.DropColumn(name: "ArriveFty", table: "Shipments");
            migrationBuilder.DropColumn(name: "DoDate", table: "Shipments");
            migrationBuilder.DropColumn(name: "PermitStatus", table: "Shipments");
            migrationBuilder.DropColumn(name: "AuthorizeDate", table: "Shipments");
            migrationBuilder.DropColumn(name: "DestinationCountry", table: "Shipments");
            migrationBuilder.DropColumn(name: "EtdPort", table: "Shipments");
            migrationBuilder.DropColumn(name: "Crd", table: "Shipments");
            migrationBuilder.DropColumn(name: "Etd", table: "Shipments");
            migrationBuilder.DropColumn(name: "Atd", table: "Shipments");
            migrationBuilder.DropColumn(name: "CheckInDate", table: "Shipments");
            migrationBuilder.DropColumn(name: "CutOffDate", table: "Shipments");
            migrationBuilder.DropColumn(name: "AirCutoffAt", table: "Shipments");
            migrationBuilder.DropColumn(name: "CyCutoffAt", table: "Shipments");
            migrationBuilder.DropColumn(name: "SiCutoffAt", table: "Shipments");
            migrationBuilder.DropColumn(name: "VgmCutoffAt", table: "Shipments");
            migrationBuilder.DropColumn(name: "StuffingDate", table: "Shipments");
            migrationBuilder.DropColumn(name: "CoForm", table: "Shipments");
            migrationBuilder.DropColumn(name: "CoNumber", table: "Shipments");
            migrationBuilder.DropColumn(name: "CoStatus", table: "Shipments");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "OriginCountry",
                table: "Shipments",
                type: "character varying(2)",
                maxLength: 2,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "Ata",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "ArriveFty",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "DoDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PermitStatus",
                table: "Shipments",
                type: "character varying(10)",
                maxLength: 10,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "AuthorizeDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "DestinationCountry",
                table: "Shipments",
                type: "character varying(2)",
                maxLength: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "EtdPort",
                table: "Shipments",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "Crd",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "Etd",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "Atd",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "CheckInDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "CutOffDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateTime?>(
                name: "AirCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime?>(
                name: "CyCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime?>(
                name: "SiCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime?>(
                name: "VgmCutoffAt",
                table: "Shipments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly?>(
                name: "StuffingDate",
                table: "Shipments",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoForm",
                table: "Shipments",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoNumber",
                table: "Shipments",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CoStatus",
                table: "Shipments",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.Sql("""UPDATE "Shipments" AS s SET "OriginCountry" = d."OriginCountry", "Ata" = d."Ata", "ArriveFty" = d."ArriveFty", "DoDate" = d."DoDate", "PermitStatus" = d."PermitStatus", "AuthorizeDate" = d."AuthorizeDate" FROM "ShipmentImportDetails" AS d WHERE d."ShipmentId" = s."Id";""");
            migrationBuilder.Sql("""UPDATE "Shipments" AS s SET "DestinationCountry" = d."DestinationCountry", "EtdPort" = d."EtdPort", "Crd" = d."Crd", "Etd" = d."Etd", "Atd" = d."Atd", "CheckInDate" = d."CheckInDate", "CutOffDate" = d."CutOffDate", "AirCutoffAt" = d."AirCutoffAt", "CyCutoffAt" = d."CyCutoffAt", "SiCutoffAt" = d."SiCutoffAt", "VgmCutoffAt" = d."VgmCutoffAt", "StuffingDate" = d."StuffingDate", "CoForm" = d."CoForm", "CoNumber" = d."CoNumber", "CoStatus" = d."CoStatus" FROM "ShipmentExportDetails" AS d WHERE d."ShipmentId" = s."Id";""");

            migrationBuilder.CreateIndex(
                name: "IX_Shipments_Etd",
                table: "Shipments",
                column: "Etd");

            migrationBuilder.DropTable(name: "ShipmentImportDetails");

            migrationBuilder.DropTable(name: "ShipmentExportDetails");
        }
    }
}
