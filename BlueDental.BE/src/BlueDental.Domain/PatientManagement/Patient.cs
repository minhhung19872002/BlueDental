using System;
using System.Collections.Generic;
using System.Linq;
using BlueDental.PatientManagement.Values;
using Volo.Abp;
using Volo.Abp.Domain.Entities.Auditing;

namespace BlueDental.PatientManagement;

/// <summary>
/// Aggregate root for the Patient bounded context.
/// Encapsulates patient demographics, dental chart, and medical history.
/// </summary>
public class Patient : FullAuditedAggregateRoot<Guid>
{
    private readonly List<Guid> _tagIds = new();
    private readonly List<Guid> _diseaseHistoryEntryIds = new();
    private readonly List<PatientExaminationReason> _examinationReasons = new();
    private readonly List<PatientGuardian> _guardians = new();

    public string PatientCode { get; private set; } = default!;
    public string FirstName { get; private set; } = default!;
    public string LastName { get; private set; } = default!;

    /// <summary>Vietnamese order — họ first, then tên, as every screen shows it.</summary>
    public string FullName => $"{LastName} {FirstName}".Trim();

    /// <summary>
    /// Optional: the reference's "BE:Common:CreateRecord" form does not require a birth date,
    /// and rows registered at the front desk regularly have none.
    /// </summary>
    public DateOnly? DateOfBirth { get; private set; }

    public Gender Gender { get; private set; }
    public ContactInfo Contact { get; private set; } = default!;
    public string? NationalId { get; private set; }
    public string? BloodType { get; private set; }
    public string? MedicalAlerts { get; private set; }
    public PatientStatus Status { get; private set; }
    public Guid BranchId { get; private set; }
    public DateTimeOffset RegisteredAt { get; private set; }

    // ── The rest of what the hồ sơ dialog collects ───────────────────────────

    /// <summary>Chọn loại nguồn đến — a group of the Nguồn đến catalog.</summary>
    public Guid? SourceTaxonomyId { get; private set; }

    /// <summary>Kênh kết nối — an entry inside that group.</summary>
    public Guid? SourceEntryId { get; private set; }

    /// <summary>Nghề nghiệp — an entry of the Nghề nghiệp catalog.</summary>
    public Guid? OccupationEntryId { get; private set; }

    /// <summary>Free text used when the occupation picker's Khác box is ticked.</summary>
    public string? OccupationOther { get; private set; }

    /// <summary>Số thẻ BHYT.</summary>
    public string? InsuranceNumber { get; private set; }

    /// <summary>Tỉnh/ Thành phố — code from the shared province list.</summary>
    public string? ProvinceCode { get; private set; }

    /// <summary>Xã/ Phường — code from that province's ward list.</summary>
    public string? WardCode { get; private set; }

    /// <summary>
    /// Địa chỉ cũ — the address as printed on the CCCD, still in the pre-2025
    /// province / district / ward shape. Kept verbatim beside the new-shape
    /// address above because the two tiers no longer map one to one.
    /// </summary>
    public string? OldAddress { get; private set; }

    /// <summary>Ghi chú.</summary>
    public string? Note { get; private set; }

    /// <summary>
    /// ID hệ thống — the record's id in the clinic's old software, carried by
    /// the patient roster file (F-69). A record with one came from the old
    /// system; unique within a branch.
    /// </summary>
    public string? LegacyId { get; private set; }

    /// <summary>
    /// Bác sĩ chỉ định (F-99) — an IdentityUser flagged IsDentist. Only a
    /// default for the next booking, never a lock: the editor fills it in and
    /// the user may pick someone else.
    /// </summary>
    public Guid? DesignatedDentistId { get; private set; }

    /// <summary>
    /// Lý do đến khám — a dated list, not one note. The profile card prints
    /// every line; the hồ sơ dialog only ever edits the root one.
    /// </summary>
    public IReadOnlyCollection<PatientExaminationReason> ExaminationReasons =>
        _examinationReasons.AsReadOnly();

    /// <summary>
    /// What the hồ sơ dialog's Lý do đến khám box shows: the text of the first
    /// reason the record was given, or nothing when it has none.
    /// </summary>
    public string? ExaminationReason =>
        _examinationReasons.FirstOrDefault(reason => reason.IsRoot)?.Content;

    /// <summary>Thẻ hồ sơ — ids from the branch's PatientTag catalog.</summary>
    public IReadOnlyCollection<Guid> TagIds => _tagIds.AsReadOnly();

    /// <summary>Tiểu sử bệnh — entry ids from the Lịch sử bệnh catalog.</summary>
    public IReadOnlyCollection<Guid> DiseaseHistoryEntryIds => _diseaseHistoryEntryIds.AsReadOnly();

    /// <summary>Người giám hộ — in the order the dialog lists them.</summary>
    public IReadOnlyCollection<PatientGuardian> Guardians =>
        _guardians.OrderBy(guardian => guardian.SortOrder).ToList().AsReadOnly();

    protected Patient() { }

    /// <summary>
    /// Factory method to register a new patient.
    /// </summary>
    public static Patient Register(
        Guid id,
        string patientCode,
        string firstName,
        string lastName,
        DateOnly? dateOfBirth,
        Gender gender,
        ContactInfo contact,
        Guid branchId,
        string? nationalId = null)
    {
        Check.NotNullOrWhiteSpace(patientCode, nameof(patientCode));
        // Only the family name is required: the dialog collects one "BE:Field:FullName"
        // and a single-word name is a whole name, not half of one.
        Check.NotNullOrWhiteSpace(lastName, nameof(lastName));
        GuardName(firstName, lastName);
        GuardDateOfBirth(dateOfBirth);

        var patient = new Patient
        {
            Id = id,
            PatientCode = patientCode,
            FirstName = firstName,
            LastName = lastName,
            DateOfBirth = dateOfBirth,
            Gender = gender,
            Contact = contact,
            BranchId = branchId,
            Status = PatientStatus.Active,
            RegisteredAt = DateTimeOffset.UtcNow
        };
        patient.SetNationalId(nationalId);
        return patient;
    }

    public Patient UpdateDemographics(
        string firstName,
        string lastName,
        DateOnly? dateOfBirth,
        Gender gender)
    {
        Check.NotNullOrWhiteSpace(lastName, nameof(lastName));
        GuardName(firstName, lastName);
        GuardDateOfBirth(dateOfBirth);

        FirstName = firstName;
        LastName = lastName;
        DateOfBirth = dateOfBirth;
        Gender = gender;
        return this;
    }

    /// <summary>
    /// Bug list item 30: "DUNG-TEST &lt;b&gt;@#$%&lt;/b&gt; 123" was saved as a name. Only
    /// letters, digits, spaces and - . ' are kept (owner 2026-10-07).
    /// </summary>
    private static void GuardName(string? firstName, string lastName)
    {
        if (!PersonName.IsValid(lastName) || (!string.IsNullOrEmpty(firstName) && !PersonName.IsValid(firstName)))
        {
            throw new Volo.Abp.BusinessException(BlueDentalDomainErrorCodes.PatientManagement.InvalidPatientName);
        }
    }

    public Patient UpdateContact(ContactInfo contact)
    {
        Contact = contact;
        return this;
    }

    public Patient SetNationalId(string? nationalId)
    {
        if (!string.IsNullOrWhiteSpace(nationalId) && !System.Text.RegularExpressions.Regex.IsMatch(nationalId.Trim(), @"^\d{12}$"))
        {
            throw new Volo.Abp.BusinessException(BlueDentalDomainErrorCodes.PatientManagement.InvalidNationalId);
        }

        NationalId = nationalId?.Trim();
        return this;
    }

    public Patient UpdateMedicalInfo(string? bloodType, string? medicalAlerts)
    {
        BloodType = bloodType;
        MedicalAlerts = medicalAlerts;
        return this;
    }

    /// <summary>
    /// The record's own code. The reference lets the front desk overwrite the
    /// numeric half of the suggested code, so it is not frozen at registration.
    /// </summary>
    public Patient SetPatientCode(string patientCode)
    {
        Check.NotNullOrWhiteSpace(patientCode, nameof(patientCode));
        PatientCode = patientCode;
        return this;
    }

    /// <summary>Where the patient came from: a source group and its channel.</summary>
    public Patient SetSource(Guid? sourceTaxonomyId, Guid? sourceEntryId)
    {
        // A channel without its group is meaningless — the dialog disables the
        // channel picker until a group is chosen, and the record keeps that rule.
        SourceTaxonomyId = sourceTaxonomyId;
        SourceEntryId = sourceTaxonomyId.HasValue ? sourceEntryId : null;
        return this;
    }

    /// <summary>Nghề nghiệp: a catalog entry, or free text behind the Khác tick.</summary>
    public Patient SetOccupation(Guid? occupationEntryId, string? occupationOther)
    {
        OccupationEntryId = occupationEntryId;
        OccupationOther = Trimmed(occupationOther);
        return this;
    }

    public Patient SetInsuranceNumber(string? insuranceNumber)
    {
        InsuranceNumber = Trimmed(insuranceNumber);
        return this;
    }

    /// <summary>Codes only — a renamed province must not leave stale text on the row.</summary>
    public Patient SetResidence(string? provinceCode, string? wardCode)
    {
        ProvinceCode = Trimmed(provinceCode);
        WardCode = ProvinceCode is null ? null : Trimmed(wardCode);
        return this;
    }

    public Patient SetOldAddress(string? oldAddress)
    {
        OldAddress = Trimmed(oldAddress);
        return this;
    }

    public Patient SetNote(string? note)
    {
        Note = Trimmed(note);
        return this;
    }

    public Patient SetLegacyId(string? legacyId)
    {
        LegacyId = Check.Length(Trimmed(legacyId), nameof(legacyId), MaxLegacyIdLength);
        return this;
    }

    public const int MaxLegacyIdLength = 50;

    /// <summary>
    /// What the hồ sơ dialog's Lý do đến khám box writes: it rewrites the root
    /// reason in place rather than adding a line, which is why editing a record
    /// twice leaves one entry on the card and not two. Clearing the box removes
    /// the root line; the ones added from the card's + button stay.
    /// </summary>
    public Patient SetRootExaminationReason(Guid id, string? content, DateTimeOffset recordedAt)
    {
        var trimmed = Trimmed(content);
        var root = _examinationReasons.FirstOrDefault(reason => reason.IsRoot);

        if (trimmed is null)
        {
            if (root is not null)
            {
                _examinationReasons.Remove(root);
            }

            return this;
        }

        if (root is null)
        {
            _examinationReasons.Add(new PatientExaminationReason(id, trimmed, null, isRoot: true, recordedAt));
        }
        else
        {
            root.SetContent(trimmed);
        }

        return this;
    }

    /// <summary>
    /// The card's + button. Appends a dated line; the first line a record ever
    /// gets becomes its root, so the hồ sơ dialog and the card agree on which
    /// reason opened the record whichever door it came through.
    /// </summary>
    public PatientExaminationReason AddExaminationReason(
        Guid id,
        string content,
        string? note,
        DateTimeOffset recordedAt)
    {
        var reason = new PatientExaminationReason(
            id,
            content,
            note,
            isRoot: _examinationReasons.Count == 0,
            recordedAt);

        _examinationReasons.Add(reason);
        return reason;
    }

    /// <summary>Replaces the tag set whole — the form edits it as one picker.</summary>
    public Patient SetTags(IEnumerable<Guid> tagIds)
    {
        _tagIds.Clear();
        _tagIds.AddRange(tagIds.Distinct());
        return this;
    }

    /// <summary>
    /// Bác sĩ chỉ định — the doctor a new Tạo lịch hẹn fills in for this
    /// patient (F-99). Null takes it off. Bookings already made keep theirs.
    /// </summary>
    public Patient SetDesignatedDentist(Guid? dentistId)
    {
        DesignatedDentistId = dentistId == Guid.Empty ? null : dentistId;
        return this;
    }

    /// <summary>Replaces the ticked Tiểu sử bệnh boxes whole.</summary>
    public Patient SetDiseaseHistory(IEnumerable<Guid> entryIds)
    {
        _diseaseHistoryEntryIds.Clear();
        _diseaseHistoryEntryIds.AddRange(entryIds.Distinct());
        return this;
    }

    /// <summary>
    /// Replaces the guardian group whole, as the popup edits it: rows whose id
    /// is already on file are rewritten in place (keeping when they consented),
    /// new rows are added and rows left out are dropped. The consent tick is one
    /// box for the whole group, so it is checked once, not per guardian.
    /// </summary>
    public Patient SetGuardians(
        IReadOnlyList<PatientGuardianData> guardians,
        bool consented,
        Func<Guid> newId,
        DateTimeOffset now)
    {
        if (guardians.Count > PatientGuardianConsts.MaxPerPatient)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.TooManyGuardians);
        }

        if (guardians.Count > 0)
        {
            if (guardians.Count(guardian => guardian.IsPrimaryContact) != 1)
            {
                throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.GuardianPrimaryContactRequired);
            }

            if (!consented)
            {
                throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.GuardianConsentRequired);
            }
        }

        var kept = new List<PatientGuardian>(guardians.Count);
        for (var index = 0; index < guardians.Count; index++)
        {
            var data = guardians[index];
            var existing = data.Id.HasValue
                ? _guardians.FirstOrDefault(guardian => guardian.Id == data.Id.Value)
                : null;

            if (existing is null)
            {
                kept.Add(new PatientGuardian(newId(), data, index, now));
            }
            else
            {
                existing.Apply(data, index);
                kept.Add(existing);
            }
        }

        _guardians.RemoveAll(guardian => !kept.Contains(guardian));
        _guardians.AddRange(kept.Where(guardian => !_guardians.Contains(guardian)));
        return this;
    }

    /// <summary>
    /// A guardian who came for treatment and was given a hồ sơ of their own
    /// (P2710_02): the declaration stays, now pointing at that hồ sơ. A
    /// guardian already linked to a hồ sơ is left alone.
    /// </summary>
    public bool LinkGuardianTo(Guid guardianId, Guid patientId)
    {
        var guardian = _guardians.FirstOrDefault(g => g.Id == guardianId);
        if (guardian is null || guardian.LinkedPatientId.HasValue || patientId == Id)
        {
            return false;
        }

        guardian.LinkTo(patientId);
        return true;
    }

    /// <summary>
    /// Under-16s need someone to answer for them. Age is the BA's "năm hiện
    /// tại − năm sinh", so a child turns 16 on 1 January of that year, not on
    /// the birthday. A record without a birth date is not held to it.
    /// </summary>
    public void EnsureGuardianRequirement(DateOnly today)
    {
        if (RequiresGuardian(today) && _guardians.Count == 0)
        {
            throw new BusinessException(BlueDentalDomainErrorCodes.PatientManagement.GuardianRequired);
        }
    }

    public bool RequiresGuardian(DateOnly today) =>
        DateOfBirth.HasValue && today.Year - DateOfBirth.Value.Year < PatientGuardianConsts.RequiredUnderAge;

    public Patient Deactivate()
    {
        Status = PatientStatus.Inactive;
        return this;
    }

    public Patient Transfer(Guid newBranchId)
    {
        BranchId = newBranchId;
        Status = PatientStatus.Transferred;
        return this;
    }

    private static string? Trimmed(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static void GuardDateOfBirth(DateOnly? dateOfBirth)
    {
        if (dateOfBirth.HasValue && dateOfBirth.Value > DateOnly.FromDateTime(DateTime.UtcNow))
        {
            throw new BusinessException(
                BlueDentalDomainErrorCodes.PatientManagement.InvalidDateOfBirth,
                "Date of birth cannot be in the future.");
        }
    }
}
