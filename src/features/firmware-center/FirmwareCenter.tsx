import { useEffect, useState } from "react";
import { Alert, Badge, Box, Button, Card, Group, Skeleton, Stack, Table, Text, ThemeIcon } from "@mantine/core";
import type { FirmwareInfo } from "@/entities/firmware";
import { firmwareApi } from "@/platform";
import { sizeText } from "@/shared/lib";
import { EmptyState, Icon, SectionCard } from "@/shared/ui";

export function FirmwareCenter() {
  const [info, setInfo] = useState<FirmwareInfo | null>(null);
  const [error, setError] = useState("");
  const [errorSource, setErrorSource] = useState<"read" | "open" | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      setInfo(await firmwareApi.info());
      setError("");
      setErrorSource(null);
    } catch (reason) {
      setError(`读取固件缓存失败：${String(reason)}`);
      setErrorSource("read");
    } finally {
      setLoading(false);
    }
  };

  const openDir = async () => {
    try {
      await firmwareApi.openDir();
      if (errorSource === "open") {
        setError("");
        setErrorSource(null);
      }
    } catch (reason) {
      setError(`打开固件目录失败：${String(reason)}`);
      setErrorSource("open");
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const packages = info?.packages ?? [];
  const badCount = packages.filter((item) => !item.md5Ok).length;

  return (
    <Stack gap="lg">
      <SectionCard
        title="固件缓存"
        description="读取官方软件缓存目录并校验 MD5；不会联网下载或向设备发送固件。"
        actions={
          <>
            <Button
              variant="default"
              leftSection={<Icon name="folder" size={16} />}
              onClick={() => void openDir()}
            >
              打开目录
            </Button>
            <Button
              variant="light"
              leftSection={<Icon name="refresh" size={16} />}
              loading={loading}
              onClick={() => void refresh()}
            >
              刷新
            </Button>
          </>
        }
      >
        <Box className="raw-frame">{info?.root ?? "C:\\ProgramData\\HECATE\\firmwareupgrade\\gx03"}</Box>

        <Group gap="xs" mt="md">
          <Badge variant="light" color="gray">
            {packages.length} 个缓存包
          </Badge>
          {packages.length > 0 ? (
            <Badge
              variant="light"
              color={badCount === 0 ? "green" : "red"}
              leftSection={<Icon name={badCount === 0 ? "check" : "alert"} size={12} />}
            >
              {badCount === 0 ? "全部校验通过" : `${badCount} 项校验异常`}
            </Badge>
          ) : null}
        </Group>

        {error ? (
          <Alert color="red" variant="light" title="固件操作失败" icon={<Icon name="alert" size={18} />} mt="md">
            <Stack gap="sm" align="flex-start">
              <Text size="sm">{error}</Text>
              {errorSource === "read" ? (
                <Button size="compact-sm" variant="light" color="red" onClick={() => void refresh()}>
                  重试读取
                </Button>
              ) : errorSource === "open" ? (
                <Button size="compact-sm" variant="light" color="red" onClick={() => void openDir()}>
                  再次打开目录
                </Button>
              ) : null}
            </Stack>
          </Alert>
        ) : null}

        <Box mt="md">
          {!info && error ? null : loading && !info ? (
            <Stack gap={8}>
              <Skeleton height={34} radius="sm" />
              <Skeleton height={34} radius="sm" />
              <Skeleton height={34} radius="sm" />
            </Stack>
          ) : packages.length === 0 ? (
            <EmptyState
              icon="archive"
              title="未找到缓存固件"
              description="官方软件下载固件后会缓存在此目录。打开目录后可以确认文件是否存在。"
              action={
                <Button variant="light" leftSection={<Icon name="folder" size={16} />} onClick={() => void openDir()}>
                  打开固件目录
                </Button>
              }
            />
          ) : (
            <Table highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={90}>类型</Table.Th>
                  <Table.Th w={90}>版本</Table.Th>
                  <Table.Th>文件</Table.Th>
                  <Table.Th w={100} style={{ textAlign: "right" }}>
                    大小
                  </Table.Th>
                  <Table.Th w={130}>校验</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {packages.map((item) => (
                  <Table.Tr key={item.key}>
                    <Table.Td>{item.key}</Table.Td>
                    <Table.Td>{item.version || "—"}</Table.Td>
                    <Table.Td>
                      <Text size="xs" ff="monospace">
                        {item.filename || "—"}
                      </Text>
                    </Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>{sizeText(item.size)}</Table.Td>
                    <Table.Td>
                      <Badge
                        color={item.md5Ok ? "green" : "red"}
                        variant="light"
                        leftSection={<Icon name={item.md5Ok ? "check" : "alert"} size={12} />}
                        title={item.md5Ok ? item.md5 : `期望 ${item.md5}，实际 ${item.actualMd5 || "无"}`}
                      >
                        {item.md5Ok ? "MD5 通过" : item.exists ? "MD5 不匹配" : "文件缺失"}
                      </Badge>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}
        </Box>
      </SectionCard>

      <Card>
        <Group justify="space-between" align="flex-start" gap="lg" wrap="nowrap">
          <Group gap="md" align="flex-start" wrap="nowrap">
            <ThemeIcon size={40} radius="xl" variant="light" color="yellow">
              <Icon name="shield" size={20} />
            </ThemeIcon>
            <Box style={{ minWidth: 0 }}>
              <Text fw={600} fz={14}>
                固件刷写尚未启用
              </Text>
              <Text size="xs" c="dimmed" mt={4} lh={1.6} maw={640}>
                当前没有经过验证的设备端恢复路径，此版本不会向真机发送固件流。缓存包校验通过并不代表设备会接受升级。
              </Text>
            </Box>
          </Group>
          <Badge
            variant="light"
            color="gray"
            size="md"
            leftSection={<Icon name="shield" size={13} />}
            style={{ flex: "0 0 auto" }}
          >
            未启用
          </Badge>
        </Group>
      </Card>
    </Stack>
  );
}