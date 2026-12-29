namespace BlueDental.PatientManagement;

/// <summary>
/// The tab a mẫu lược đồ sits under in the drawing pad's "Mẫu đã lưu" column
/// (R-1398, BA 2026-12-29): "Trái" or "Phải". Templates saved before the tabs
/// existed are all "Trái".
/// </summary>
public enum DrawingTemplateSide
{
    Left = 1,
    Right = 2,
}
