using System.Runtime.InteropServices;

namespace audioctl;

internal enum EDataFlow { Render = 0, Capture = 1, All = 2 }
internal enum ERole { Console = 0, Multimedia = 1, Communications = 2 }
internal enum EDeviceState { Active = 1 }

[StructLayout(LayoutKind.Sequential)]
internal struct PROPERTYKEY { public Guid fmtid; public uint pid; }

[StructLayout(LayoutKind.Explicit)]
internal struct PROPVARIANT
{
    [FieldOffset(0)] public ushort vt;
    [FieldOffset(8)] public IntPtr pointerValue;
    [FieldOffset(8)] public uint uintValue;
}

[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IPropertyStore
{
    int GetCount(out uint count);
    int GetAt(uint index, out PROPERTYKEY key);
    int GetValue(ref PROPERTYKEY key, out PROPVARIANT value);
    int SetValue(ref PROPERTYKEY key, ref PROPVARIANT value);
    int Commit();
}

[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDevice
{
    int Activate(ref Guid iid, uint clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    int OpenPropertyStore(uint access, out IPropertyStore properties);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    int GetState(out uint state);
}

[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDeviceCollection
{
    int GetCount(out uint count);
    int Item(uint index, out IMMDevice device);
}

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IMMDeviceEnumerator
{
    int EnumAudioEndpoints(EDataFlow dataFlow, uint stateMask, out IMMDeviceCollection devices);
    int GetDefaultAudioEndpoint(EDataFlow dataFlow, ERole role, out IMMDevice endpoint);
    int GetDevice(string id, out IMMDevice device);
    int RegisterEndpointNotificationCallback(IntPtr client);
    int UnregisterEndpointNotificationCallback(IntPtr client);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
internal class MMDeviceEnumeratorComObject { }

[ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
internal class PolicyConfigClientComObject { }

[ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IPolicyConfig
{
    [PreserveSig] int GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string id, out IntPtr format);
    [PreserveSig] int GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, int bDefault, out IntPtr format);
    [PreserveSig] int ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id);
    [PreserveSig] int SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr endpoint, IntPtr mix);
    [PreserveSig] int GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, int bDefault, out long defaultPeriod, out long minPeriod);
    [PreserveSig] int SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string id, ref long period);
    [PreserveSig] int GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, out IntPtr mode);
    [PreserveSig] int SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string id, ref IntPtr mode);
    [PreserveSig] int GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, int fx, IntPtr key, out PROPVARIANT value);
    [PreserveSig] int SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string id, int fx, IntPtr key, ref PROPVARIANT value);
    [PreserveSig] int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, ERole role);
    [PreserveSig] int SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string id, int visible);
}

[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
internal interface IAudioEndpointVolume
{
    int RegisterControlChangeNotify(IntPtr notify);
    int UnregisterControlChangeNotify(IntPtr notify);
    int GetChannelCount(out uint count);
    int SetMasterVolumeLevel(float level, ref Guid context);
    int SetMasterVolumeLevelScalar(float level, ref Guid context);
    int GetMasterVolumeLevel(out float level);
    int GetMasterVolumeLevelScalar(out float level);
    int SetChannelVolumeLevel(uint index, float level, ref Guid context);
    int SetChannelVolumeLevelScalar(uint index, float level, ref Guid context);
    int GetChannelVolumeLevel(uint index, out float level);
    int GetChannelVolumeLevelScalar(uint index, out float level);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid context);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    int GetVolumeStepInfo(out uint step, out uint stepCount);
    int VolumeStepUp(ref Guid context);
    int VolumeStepDown(ref Guid context);
    int QueryHardwareSupport(out uint mask);
    int GetVolumeRange(out float min, out float max, out float increment);
}

internal static class Audio
{
    private static readonly PROPERTYKEY PKEY_Device_FriendlyName = new()
    {
        fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"),
        pid = 14
    };

    public sealed record Endpoint(string Name, string Id, IMMDevice Device);

    public static IMMDeviceEnumerator Enumerator()
    {
        return (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
    }

    public static string FriendlyName(IMMDevice dev)
    {
        dev.OpenPropertyStore(0, out var store);
        var value = new PROPVARIANT();
        var key = PKEY_Device_FriendlyName;
        store.GetValue(ref key, out value);
        return value.vt == 31 ? Marshal.PtrToStringUni(value.pointerValue) ?? "" : "";
    }

    public static List<Endpoint> List(EDataFlow flow)
    {
        var en = Enumerator();
        en.EnumAudioEndpoints(flow, (uint)EDeviceState.Active, out var col);
        col.GetCount(out var count);
        var result = new List<Endpoint>();
        for (uint i = 0; i < count; i++)
        {
            col.Item(i, out var dev);
            dev.GetId(out var id);
            result.Add(new Endpoint(FriendlyName(dev), id, dev));
        }
        return result;
    }

    public static Endpoint? Find(EDataFlow flow, string match)
    {
        var list = List(flow);
        return list.FirstOrDefault(e => e.Name.Contains(match, StringComparison.OrdinalIgnoreCase))
               ?? list.FirstOrDefault(e => e.Name.Contains("HECATE", StringComparison.OrdinalIgnoreCase));
    }

    public static IAudioEndpointVolume EndpointVolume(IMMDevice dev)
    {
        var iid = typeof(IAudioEndpointVolume).GUID;
        dev.Activate(ref iid, 1, IntPtr.Zero, out var obj);
        return (IAudioEndpointVolume)obj;
    }

    public static (float Volume, bool Mute) Get(IMMDevice dev)
    {
        var vol = EndpointVolume(dev);
        var ctx = Guid.Empty;
        vol.GetMasterVolumeLevelScalar(out var level);
        vol.GetMute(out var mute);
        return (level * 100f, mute);
    }

    public static void Set(IMMDevice dev, float percent)
    {
        var vol = EndpointVolume(dev);
        var ctx = Guid.Empty;
        vol.SetMasterVolumeLevelScalar(Math.Clamp(percent / 100f, 0f, 1f), ref ctx);
    }

    public static void Mute(IMMDevice dev, bool mute)
    {
        var vol = EndpointVolume(dev);
        var ctx = Guid.Empty;
        vol.SetMute(mute, ref ctx);
    }

    public static void SetDefault(Endpoint ep)
    {
        var pc = (IPolicyConfig)new PolicyConfigClientComObject();
        foreach (var role in new[] { ERole.Console, ERole.Multimedia })
        {
            var hr = pc.SetDefaultEndpoint(ep.Id, role);
            Marshal.ThrowExceptionForHR(hr);
        }
    }
}

internal static class Program
{
    private static int Main(string[] args)
    {
        if (args.Length == 0 || args[0] == "list")
        {
            foreach (var (label, listFlow) in new[] { ("Render", EDataFlow.Render), ("Capture", EDataFlow.Capture) })
            {
                Console.WriteLine($"[{label}]");
                foreach (var e in Audio.List(listFlow))
                {
                    var (v, m) = Audio.Get(e.Device);
                    Console.WriteLine($"  {v,6:0.0}%  mute={m,-5}  {e.Name}   {e.Id}");
                }
            }
            return 0;
        }

        var flowArg = args.Length > 1 ? args[1] : "render";
        var flow = flowArg.StartsWith("cap", StringComparison.OrdinalIgnoreCase) ? EDataFlow.Capture : EDataFlow.Render;

        if (args[0] == "default")
        {
            var en = Audio.Enumerator();
            en.GetDefaultAudioEndpoint(flow, ERole.Multimedia, out var dev);
            Console.WriteLine($"{Audio.FriendlyName(dev)}  {Audio.Get(dev).Volume:0.0}%");
            return 0;
        }

        if (args[0] == "setdefault" && args.Length > 2)
        {
            var target = Audio.List(flow)
                .FirstOrDefault(e => e.Name.Contains(args[2], StringComparison.OrdinalIgnoreCase));
            if (target is null)
            {
                Console.Error.WriteLine($"endpoint not found: {args[2]}");
                return 1;
            }
            Audio.SetDefault(target);
            Console.WriteLine($"default -> {target.Name}");
            return 0;
        }

        var ep = Audio.Find(flow, "HECATE GX03 Ultra");
        if (ep is null)
        {
            Console.Error.WriteLine("HECATE GX03 Ultra endpoint not found");
            return 1;
        }

        switch (args[0])
        {
            case "get":
            {
                var (v, m) = Audio.Get(ep.Device);
                Console.WriteLine($"{v:0.0} mute={m}");
                return 0;
            }
            case "set" when args.Length > 2:
                Audio.Set(ep.Device, float.Parse(args[2]));
                Console.WriteLine($"set {args[2]}%");
                return 0;
            case "mute" when args.Length > 2:
                Audio.Mute(ep.Device, args[2] != "0");
                Console.WriteLine($"mute={args[2]}");
                return 0;
            case "name":
                Console.WriteLine(ep.Name);
                return 0;
            case "default":
            {
                var en = Audio.Enumerator();
                en.GetDefaultAudioEndpoint(flow, ERole.Multimedia, out var dev);
                Console.WriteLine($"{Audio.FriendlyName(dev)}  {Audio.Get(dev).Volume:0.0}%");
                return 0;
            }
            default:
                Console.Error.WriteLine("usage: audioctl list | get <render|capture> | set <render|capture> <pct> | mute <render|capture> <0|1>");
                return 2;
        }
    }
}