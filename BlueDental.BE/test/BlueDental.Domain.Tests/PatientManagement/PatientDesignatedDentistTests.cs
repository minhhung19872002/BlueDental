using System;
using BlueDental.PatientManagement;
using BlueDental.PatientManagement.Values;
using Shouldly;
using Xunit;

namespace BlueDental.Domain.Tests.PatientManagement;

/// <summary>
/// F-99 Bác sĩ chỉ định: a record holds at most one doctor, which may be set,
/// changed or taken off at any time.
/// </summary>
public class PatientDesignatedDentistTests
{
    private static Patient NewPatient() => Patient.Register(
        Guid.NewGuid(), "DH26001", "An", "Nguyễn Văn",
        new DateOnly(1990, 1, 1), Gender.Male,
        new ContactInfo("0901234567", null, null), Guid.NewGuid());

    [Fact]
    public void A_New_Record_Has_No_Designated_Doctor()
    {
        NewPatient().DesignatedDentistId.ShouldBeNull();
    }

    [Fact]
    public void Set_Then_Change_Keeps_Only_The_Latest_Doctor()
    {
        var (first, second) = (Guid.NewGuid(), Guid.NewGuid());
        var patient = NewPatient();

        patient.SetDesignatedDentist(first);
        patient.DesignatedDentistId.ShouldBe(first);

        patient.SetDesignatedDentist(second);
        patient.DesignatedDentistId.ShouldBe(second);
    }

    [Fact]
    public void Null_Takes_The_Doctor_Off()
    {
        var patient = NewPatient().SetDesignatedDentist(Guid.NewGuid());

        patient.SetDesignatedDentist(null);

        patient.DesignatedDentistId.ShouldBeNull();
    }

    [Fact]
    public void An_Empty_Guid_Counts_As_None()
    {
        var patient = NewPatient().SetDesignatedDentist(Guid.NewGuid());

        patient.SetDesignatedDentist(Guid.Empty);

        patient.DesignatedDentistId.ShouldBeNull();
    }
}
