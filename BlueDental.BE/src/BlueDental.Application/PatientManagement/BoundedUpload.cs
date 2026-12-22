using System;
using System.IO;
using System.Threading.Tasks;

namespace BlueDental.PatientManagement;

/// <summary>Reads an upload without ever holding more of it than the limit allows.</summary>
internal static class BoundedUpload
{
    /// <summary>
    /// Reads up to <paramref name="limit"/> bytes, so an oversized upload is
    /// never held whole: ask for one byte over the ceiling and refuse what fills it.
    /// </summary>
    public static async Task<byte[]> ReadAtMostAsync(Stream stream, int limit)
    {
        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        int read;
        while (buffer.Length < limit && (read = await stream.ReadAsync(chunk.AsMemory(0, (int)Math.Min(chunk.Length, limit - buffer.Length)))) > 0)
        {
            buffer.Write(chunk, 0, read);
        }

        return buffer.ToArray();
    }
}
