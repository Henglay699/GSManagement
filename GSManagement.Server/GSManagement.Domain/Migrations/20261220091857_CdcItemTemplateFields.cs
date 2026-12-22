using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class CdcItemTemplateFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "HsCode",
                table: "CdcItems",
                type: "character varying(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Marks",
                table: "CdcItems",
                type: "character varying(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Model",
                table: "CdcItems",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<decimal>(
                name: "NetWeightKg",
                table: "CdcItems",
                type: "numeric(14,3)",
                precision: 14,
                scale: 3,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OriginCountry",
                table: "CdcItems",
                type: "character varying(2)",
                maxLength: 2,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SerialNo",
                table: "CdcItems",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "HsCode",
                table: "CdcItems");

            migrationBuilder.DropColumn(
                name: "Marks",
                table: "CdcItems");

            migrationBuilder.DropColumn(
                name: "Model",
                table: "CdcItems");

            migrationBuilder.DropColumn(
                name: "NetWeightKg",
                table: "CdcItems");

            migrationBuilder.DropColumn(
                name: "OriginCountry",
                table: "CdcItems");

            migrationBuilder.DropColumn(
                name: "SerialNo",
                table: "CdcItems");
        }
    }
}
