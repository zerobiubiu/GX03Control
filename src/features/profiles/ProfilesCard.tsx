import { useRef, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Divider,
  FileButton,
  Group,
  Loader,
  Modal,
  ScrollArea,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import type { ProfileRecord } from "@/entities/profile";
import { formatTime } from "@/shared/lib";
import { EmptyState, Icon, InlineNotice, SectionCard } from "@/shared/ui";
import { useProfiles } from "./useProfiles";

export function ProfilesCard() {
  const {
    profiles,
    loading,
    name,
    setName,
    message,
    messageTone,
    busy,
    saveCurrent,
    overwrite,
    remove,
    load,
    importFile,
    exportProfile,
  } = useProfiles();
  const nameInput = useRef<HTMLInputElement>(null);
  const [pendingDelete, setPendingDelete] = useState<ProfileRecord | null>(null);

  const confirmDelete = () => {
    if (!pendingDelete) {
      return;
    }
    const target = pendingDelete;
    setPendingDelete(null);
    void remove(target);
  };

  return (
    <SectionCard
      title="配置文件"
      description="保存当前均衡器参数为命名配置，可载入、覆盖、导出或导入。"
      actions={
        <Badge variant="light" color="brand">
          {profiles.length} 个
        </Badge>
      }
    >
      <Group align="flex-end" wrap="nowrap" gap="sm">
        <TextInput
          ref={nameInput}
          style={{ flex: 1, maxWidth: 440 }}
          label="配置名称"
          placeholder="例如：三角洲 · 夜间"
          value={name}
          maxLength={40}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        <Button
          leftSection={<Icon name="save" size={16} />}
          color="brand"
          disabled={busy}
          onClick={() => void saveCurrent()}
        >
          保存当前
        </Button>
        <FileButton accept="application/json,.json" onChange={(file) => void importFile(file)}>
          {(props) => (
            <Button
              variant="default"
              leftSection={<Icon name="upload" size={16} />}
              disabled={busy}
              {...props}
            >
              导入
            </Button>
          )}
        </FileButton>
      </Group>

      <Divider my="md" />

      {loading ? (
        <Group justify="center" py={40}>
          <Loader size="sm" aria-label="正在读取配置文件" />
        </Group>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon="save"
          title="还没有配置文件"
          description="把当前均衡器参数保存为命名配置，方便在不同游戏与音乐场景间切换。"
          action={
            <Button variant="light" onClick={() => nameInput.current?.focus()}>
              填写名称并保存
            </Button>
          }
        />
      ) : (
        <ScrollArea.Autosize mah={272} type="auto" offsetScrollbars>
          <Table highlightOnHover verticalSpacing="xs" horizontalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>名称</Table.Th>
                <Table.Th w={220}>操作</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {profiles.map((profile) => (
                <Table.Tr key={profile.id}>
                  <Table.Td>
                    <Text size="sm" fw={500}>
                      {profile.name}
                    </Text>
                    <Text size="xs" c="dimmed" mt={2}>
                      更新于 {formatTime(profile.updatedAt)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Group gap={4} wrap="nowrap">
                      <Button
                        size="compact-xs"
                        variant="light"
                        color="brand"
                        aria-label={`载入 ${profile.name}`}
                        onClick={() => load(profile)}
                      >
                        载入
                      </Button>
                      <Button
                        size="compact-xs"
                        variant="default"
                        disabled={busy}
                        aria-label={`用当前参数覆盖 ${profile.name}`}
                        onClick={() => void overwrite(profile)}
                      >
                        覆盖
                      </Button>
                      <Button
                        size="compact-xs"
                        variant="subtle"
                        aria-label={`导出 ${profile.name}`}
                        onClick={() => exportProfile(profile)}
                      >
                        导出
                      </Button>
                      <Button
                        size="compact-xs"
                        color="red"
                        variant="subtle"
                        disabled={busy}
                        aria-label={`删除 ${profile.name}`}
                        onClick={() => setPendingDelete(profile)}
                      >
                        删除
                      </Button>
                    </Group>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea.Autosize>
      )}

      {message ? (
        <Box mt="md">
          <InlineNotice tone={messageTone}>{message}</InlineNotice>
        </Box>
      ) : null}

      <Modal
        opened={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="删除配置文件"
        size="sm"
      >
        <Text size="sm" lh={1.6}>
          确定删除「{pendingDelete?.name}」？
        </Text>
        <Box mt="md">
          <InlineNotice tone="warning">删除后无法恢复。</InlineNotice>
        </Box>
        <Group justify="flex-end" mt="lg" gap="sm">
          <Button variant="default" data-autofocus onClick={() => setPendingDelete(null)}>
            取消
          </Button>
          <Button color="red.9" leftSection={<Icon name="trash" size={15} />} onClick={confirmDelete}>
            删除
          </Button>
        </Group>
      </Modal>
    </SectionCard>
  );
}