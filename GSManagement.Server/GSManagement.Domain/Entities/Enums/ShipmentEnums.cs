namespace GSManagement.Domain.Entities.Enums;

// All stored by name (see ShipmentConfig), so new values can go anywhere.

public enum ShipmentDirection { Import, Export }

public enum FreightMethod { Sea, Air, Road, Rail }

/// <summary>Shipping terms: CY/CY (FCL), CFS/CFS (LCL), none by air.</summary>
public enum LoadType { Fcl, Lcl, None }

public enum ClearedBy { GS, Forwarder, OtherBroker }

/// <summary>Where an import permit is: the Permit stage is done once it is Approved.</summary>
public enum PermitStatus { Submitted, Verifying, Reviewing, Approved, Rejected }

/// <summary>
/// Worked out from the data: Completed once the shipment has arrived at the factory (import) or
/// departed (export); In Progress once a declaration is recorded; Exception when set by hand.
/// </summary>
public enum ShipmentStatus { Pending, InProgress, Completed, Exception, Cancelled }

/// <summary>Kinds of file attached to a shipment.</summary>
public enum DocumentType
{
    CommercialInvoice,
    PackingList,
    BillOfLading,
    CertificateOfOrigin,
    CustomsInvoicePackingList,
    AuthorizationLetter,
    ImportPermit,
    ArrivalNotice,
    DeliveryOrder,
    CustomsDeclaration,
    BookingConfirmation,
    WarehouseChecklist,
    VendorInvoice,
    Other,
}

/// <summary>What happened to a shipment, for its history.</summary>
public enum ShipmentEventType
{
    Created,
    Edited,
    Completed,
    Approved,
    Overridden,
    SentBack,
    Reassigned,
    DocumentAdded,
    DocumentRemoved,
    DocumentsRequested,
    Cancelled,
}

/// <summary>Letters and certificates kept on file for a client.</summary>
public enum ClientPaperType
{
    AuthorizationLetter,
    CdcMasterList,
    PatentTax,
    VatCertificate,
    BusinessRegistration,
    BrokerCard,
    Other,
}
