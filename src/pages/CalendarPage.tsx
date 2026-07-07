import { ChevronLeft, ChevronRight, ExternalLink, GripVertical, Search, Timer } from 'lucide-react';
import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DayScheduleEditor } from '../components/DayScheduleEditor';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { PageHeader } from '../components/PageHeader';
import { StatusBadge } from '../components/StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { canUseBackendPublish, executeBackendPublishJob, loadBackendPublishJobs } from '../services/publishApiService';
import { isScheduledJobDue } from '../services/publishService';
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, type Content, type ContentStatus, type PublishJob } from '../types';
import { dateKey, formatDateTime } from '../utils/date';

const weekLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
type CalendarSort = 'timeAsc' | 'timeDesc' | 'updatedDesc';
type CalendarKindFilter = '全部' | 'normal' | 'timed' | 'production' | 'review' | 'published';

export function CalendarPage() {
  const { data, addContent, updateContent, deleteContent, executePublishJob } = useAppData();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.calendar;
  const location = useLocation();
  const navigate = useNavigate();
  const { getAccountNames, getAccounts } = useContentMeta();
  const [cursor, setCursor] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'全部' | ContentStatus>('全部');
  const [platformId, setPlatformId] = useState('全部');
  const [accountId, setAccountId] = useState('全部');
  const [kind, setKind] = useState<CalendarKindFilter>('全部');
  const [sortBy, setSortBy] = useState<CalendarSort>('timeAsc');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [promptedJobIds, setPromptedJobIds] = useState<string[]>([]);
  const [backendPublishJobs, setBackendPublishJobs] = useState<PublishJob[]>([]);
  const [publishTaskNotice, setPublishTaskNotice] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationState = location.state as {
    from?: string;
    returnToContentDetail?: boolean;
    contentId?: string;
    highlightDate?: string;
    restoreCalendarPosition?: boolean;
    highlightId?: string;
  } | null;
  const openDateParam = searchParams.get('openDate') ?? '';
  const highlightDateParam = searchParams.get('highlightDate') ?? '';
  const openDateKey = parseDateKey(openDateParam) ? openDateParam : '';
  const highlightDateKey = parseDateKey(highlightDateParam) ? highlightDateParam : '';
  const stateDateKey = parseDateKey(navigationState?.highlightDate ?? '') ? navigationState?.highlightDate ?? '' : '';
  const targetDateKey = openDateKey || highlightDateKey || stateDateKey;
  const statusParam = searchParams.get('status') ?? '';
  const focusContentId = searchParams.get('focusContent') ?? '';
  const scheduleContentId = searchParams.get('scheduleContent') ?? '';
  const scheduleContent = data.contents.find((content) => content.id === scheduleContentId);
  const currentCalendarPath = `${location.pathname}${location.search}${location.hash}`;
  const returnContentDetailPath = navigationState?.from?.startsWith('/contents/')
    ? navigationState.from
    : focusContentId
      ? `/contents/${focusContentId}`
      : '';
  const canReturnToContentDetail = Boolean(returnContentDetailPath);

  const monthLabel = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' }).format(cursor);
  const visibleAccounts = data.accounts.filter((account) => platformId === '全部' || account.platformId === platformId);
  const statusOptions: FilterChoiceOption<'全部' | ContentStatus>[] = [
    { value: '全部', label: '全部状态' },
    ...CONTENT_STATUSES.map((item) => ({ value: item, label: CONTENT_STATUS_LABELS[item] }))
  ];
  const kindOptions: FilterChoiceOption<CalendarKindFilter>[] = [
    { value: '全部', label: '全部排期类型' },
    { value: 'normal', label: '普通排期' },
    { value: 'timed', label: '定时发布' },
    { value: 'production', label: '待生产' },
    { value: 'review', label: '待复盘' },
    { value: 'published', label: '已发布' }
  ];
  const platformOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部平台' },
    ...data.platforms.map((platform) => ({ value: platform.id, label: platform.name }))
  ];
  const accountOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部账号' },
    ...visibleAccounts.map((account) => ({ value: account.id, label: `${account.platform}/${account.name}` }))
  ];
  const sortOptions: FilterChoiceOption<CalendarSort>[] = [
    { value: 'timeAsc', label: '按发布时间升序' },
    { value: 'timeDesc', label: '按发布时间降序' },
    { value: 'updatedDesc', label: '按最近更新排序' }
  ];
  const publishJobs = useMemo(() => mergePublishJobs(backendPublishJobs, data.publishJobs), [backendPublishJobs, data.publishJobs]);
  const activeScheduledJobs = useMemo(() => publishJobs.filter((job) => job.status === 'scheduled'), [publishJobs]);
  const scheduledJobByContentId = useMemo(
    () => new Map(activeScheduledJobs.map((job) => [job.contentId, job])),
    [activeScheduledJobs]
  );

  const filteredContents = useMemo(
    () => {
      const keyword = query.trim().toLowerCase();
      return data.contents.filter((content) => {
        const accounts = getAccounts(content);
        const scheduledJob = scheduledJobByContentId.get(content.id);
        const matchStatus = status === '全部' || content.status === status;
        const matchKind = kind === '全部' || matchCalendarKind(content, scheduledJob, kind);
        const matchPlatform = platformId === '全部' || accounts.some((account) => account.platformId === platformId);
        const matchAccount = accountId === '全部' || content.accountIds.includes(accountId);
        const matchKeyword =
          !keyword ||
          content.title.toLowerCase().includes(keyword) ||
          content.category.toLowerCase().includes(keyword) ||
          content.tags.join(',').toLowerCase().includes(keyword) ||
          accounts.some((account) => `${account.platform}/${account.name}`.toLowerCase().includes(keyword));
        return content.plannedPublishAt && matchStatus && matchKind && matchPlatform && matchAccount && matchKeyword;
      });
    },
    [accountId, data.contents, getAccounts, kind, platformId, query, scheduledJobByContentId, status]
  );

  const byDay = useMemo(() => {
    const map = new Map<string, Content[]>();
    filteredContents.forEach((content) => {
      const key = dateKey(new Date(content.plannedPublishAt));
      const list = map.get(key) ?? [];
      list.push(content);
      map.set(key, list);
    });
    map.forEach((list) => list.sort((a, b) => sortCalendarContents(a, b, sortBy)));
    return map;
  }, [filteredContents, sortBy]);

  const allByDay = useMemo(() => {
    const map = new Map<string, Content[]>();
    data.contents
      .filter((content) => content.plannedPublishAt)
      .forEach((content) => {
        const key = dateKey(new Date(content.plannedPublishAt));
        const list = map.get(key) ?? [];
        list.push(content);
        map.set(key, list);
      });
    return map;
  }, [data.contents]);

  const calendarCells = useMemo(() => buildCalendar(cursor), [cursor]);

  useEffect(() => {
    let active = true;
    if (!canUseBackendPublish()) {
      setBackendPublishJobs([]);
      return;
    }

    loadBackendPublishJobs()
      .then((jobs) => {
        if (active) setBackendPublishJobs(jobs);
      })
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : '读取后端发布任务失败。';
        setPublishTaskNotice(message);
        feedback.error('读取发布任务失败', message);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!openDateKey) return;
    const parsed = parseDateKey(openDateKey);
    if (!parsed) return;
    setCursor(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    setSelectedDate(parsed);
  }, [openDateKey]);

  useEffect(() => {
    if (!targetDateKey) return;
    const parsed = parseDateKey(targetDateKey);
    if (!parsed) return;
    setCursor(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
  }, [targetDateKey]);

  useEffect(() => {
    if (!targetDateKey) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-date-key="${targetDateKey}"]`)?.scrollIntoView({
        block: 'center',
        behavior: 'smooth'
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [calendarCells, targetDateKey]);

  useEffect(() => {
    if (CONTENT_STATUSES.includes(statusParam as ContentStatus)) {
      setStatus(statusParam as ContentStatus);
    } else {
      setStatus('全部');
    }
  }, [statusParam]);

  useEffect(() => {
    const dueJob = activeScheduledJobs.find((job) => isScheduledJobDue(job) && !promptedJobIds.includes(job.id));
    if (!dueJob) return;
    setPromptedJobIds((current) => [...current, dueJob.id]);
    const content = data.contents.find((item) => item.id === dueJob.contentId);
    void feedback.confirm({
      title: '定时发布已到时间',
      description: `「${content?.title ?? '未命名内容'}」已到发布时间。未接入真实 API 的平台会生成辅助发布项。`,
      confirmLabel: '进入辅助发布',
      loadingLabel: '执行中'
    }).then((confirmed) => {
    if (!confirmed) return;
    if (backendPublishJobs.some((job) => job.id === dueJob.id)) {
      void executeBackendPublishJob(dueJob.id)
        .then((job) => {
          setBackendPublishJobs((current) => mergePublishJobs([job], current));
          setPublishTaskNotice('已进入辅助发布流程。未接入官方 API 的平台不会自动发布。');
          feedback.success('辅助发布中', '未接入官方 API 的平台不会自动发布。');
        })
        .catch((error) => {
          const message = error instanceof Error ? error.message : '执行后端定时发布任务失败。';
          setPublishTaskNotice(message);
          feedback.error('执行定时发布失败', message);
        });
      return;
    }
    executePublishJob(dueJob.id);
    feedback.success('辅助发布中', '当前只做人工发布提醒，不会自动发到平台。');
    });
  }, [activeScheduledJobs, backendPublishJobs, data.contents, executePublishJob, feedback, promptedJobIds]);

  const moveMonth = (offset: number) => {
    setCursor((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  const openDay = (date: Date) => {
    setSelectedDate(date);
    const next = new URLSearchParams(searchParams);
    next.set('openDate', dateKey(date));
    setSearchParams(next, { replace: true });
  };

  const closeDay = () => {
    setSelectedDate(null);
    const next = new URLSearchParams(searchParams);
    next.delete('openDate');
    next.delete('source');
    next.delete('scheduleContent');
    setSearchParams(next, { replace: true });
  };

  const returnToContentDetail = () => {
    if (!returnContentDetailPath) return;
    navigate(returnContentDetailPath, {
      state: {
        restoreDetailPosition: true
      }
    });
  };

  const handleDrop = (date: Date, contentId: string) => {
    const content = data.contents.find((item) => item.id === contentId);
    if (!content) return;
    updateContent(content.id, {
      plannedPublishAt: mergeDateWithExistingTime(date, content.plannedPublishAt)
    });
    feedback.success('已同步到日历', `「${content.title}」已调整到 ${dateKey(date)}。`);
    setDragOverKey(null);
  };

  return (
    <>
      <PageHeader
        eyebrow="内容排期"
        title="安排你的发布计划"
        description="点击日期添加或修改内容，也可以拖动卡片快速调整发布时间。"
        actions={
          <>
            {canReturnToContentDetail ? (
              <button className="secondary-button fit-button" type="button" onClick={returnToContentDetail}>
                <ChevronLeft size={16} />
                返回内容详情
              </button>
            ) : null}
            <div className="calendar-actions">
              <button className="icon-button" type="button" onClick={() => moveMonth(-1)} aria-label="上个月">
                <ChevronLeft size={18} />
              </button>
              <strong>{monthLabel}</strong>
              <button className="icon-button" type="button" onClick={() => moveMonth(1)} aria-label="下个月">
                <ChevronRight size={18} />
              </button>
            </div>
          </>
        }
      />

      <section className="filter-bar">
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="状态" value={status} options={statusOptions} mode="chips" onChange={setStatus} />
            <FilterChoiceGroup label="排期" value={kind} options={kindOptions} mode="chips" onChange={setKind} />
            <FilterChoiceGroup
              label="平台"
              value={platformId}
              options={platformOptions}
              mode="chips"
              onChange={(value) => {
                setPlatformId(value);
                setAccountId('全部');
              }}
            />
            <FilterChoiceGroup label="账号" value={accountId} options={accountOptions} mode="chips" onChange={setAccountId} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={status} onChange={(event) => setStatus(event.target.value as '全部' | ContentStatus)}>
          <option value="全部">全部状态</option>
          {CONTENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {CONTENT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
        <select value={kind} onChange={(event) => setKind(event.target.value as CalendarKindFilter)}>
          <option value="全部">全部排期类型</option>
          <option value="normal">普通排期</option>
          <option value="timed">定时发布</option>
          <option value="production">待生产</option>
          <option value="review">待复盘</option>
          <option value="published">已发布</option>
        </select>
        <select
          value={platformId}
          onChange={(event) => {
            setPlatformId(event.target.value);
            setAccountId('全部');
          }}
        >
          <option value="全部">全部平台</option>
          {data.platforms.map((platform) => (
            <option key={platform.id} value={platform.id}>
              {platform.name}
            </option>
          ))}
        </select>
        <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="全部">全部账号</option>
          {visibleAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.platform}/{account.name}
            </option>
          ))}
        </select>
          </>
        ) : null}
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、账号、栏目、标签" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <FilterChoiceGroup label="排序" value={sortBy} options={sortOptions} mode="chips" onChange={setSortBy} />
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as CalendarSort)}>
          <option value="timeAsc">按发布时间升序</option>
          <option value="timeDesc">按发布时间降序</option>
          <option value="updatedDesc">按最近更新排序</option>
        </select>
          </>
        ) : null}
      </section>

      {publishTaskNotice ? <div className="success-message publish-api-message">{publishTaskNotice}</div> : null}

      <section className="calendar-grid">
        {weekLabels.map((label) => (
          <div className="calendar-week-label" key={label}>
            {label}
          </div>
        ))}
        {calendarCells.map((cell, index) => {
          if (!cell) return <div className="calendar-cell calendar-empty" key={`empty-${index}`} />;
          const key = dateKey(cell);
          const list = byDay.get(key) ?? [];
          const isToday = key === dateKey(new Date());
          const isTargeted = key === targetDateKey;
          return (
            <div
              className={`calendar-cell ${isToday ? 'calendar-today' : ''} ${isTargeted ? 'calendar-targeted' : ''} ${dragOverKey === key ? 'calendar-drop-active' : ''}`}
              key={key}
              data-date-key={key}
              onClick={() => openDay(cell)}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDragOverKey(key);
              }}
              onDragLeave={() => setDragOverKey((current) => (current === key ? null : current))}
              onDrop={(event) => {
                event.preventDefault();
                const contentId = event.dataTransfer.getData('text/plain');
                if (contentId) handleDrop(cell, contentId);
              }}
            >
              <div className="calendar-date">
                <button className="calendar-date-button" type="button" onClick={() => openDay(cell)}>
                  {cell.getDate()}
                </button>
                <span>{list.length ? `${list.length} 条` : '点击添加'}</span>
              </div>
              <CalendarItemsViewport>
                {list.map((content) => (
                  <CalendarItem
                    key={content.id}
                    content={content}
                    accountNames={getAccountNames(content)}
                    scheduledJob={scheduledJobByContentId.get(content.id)}
                    detailState={{
                      from: currentCalendarPath,
                      preserveListPosition: true,
                      highlightId: content.id,
                      calendarDateKey: key
                    }}
                    onOpen={() => openDay(cell)}
                    onDragEnd={() => setDragOverKey(null)}
                  />
                ))}
              </CalendarItemsViewport>
            </div>
          );
        })}
      </section>

      {selectedDate ? (
        <DayScheduleEditor
          date={selectedDate}
          contents={allByDay.get(dateKey(selectedDate)) ?? []}
          scheduleContent={scheduleContent}
          accounts={data.accounts}
          getAccountNames={getAccountNames}
          onClose={closeDay}
          onAddContent={(input) => {
            const content = addContent(input);
            feedback.success('已新增日历安排', `「${content.title}」已同步到内容生产。`);
            return content;
          }}
          onUpdateContent={(id, patch) => {
            updateContent(id, patch);
            feedback.success('当天安排已保存', '内容状态和计划时间已同步。');
          }}
          onDeleteContent={(id) => {
            deleteContent(id);
            feedback.success('内容已删除', '该内容已从日历和内容生产中移除。');
          }}
        />
      ) : null}
    </>
  );
}

function CalendarItemsViewport({ children }: { children: ReactNode }) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef({
    active: false,
    moved: false,
    pointerId: -1,
    startY: 0,
    scrollTop: 0
  });
  const [isDragging, setIsDragging] = useState(false);

  const startDragScroll = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const viewport = viewportRef.current;
    const target = event.target as HTMLElement;
    if (!viewport || viewport.scrollHeight <= viewport.clientHeight) return;
    if (target.closest('a, button, input, select, textarea, .calendar-item-draggable')) return;

    dragState.current = {
      active: true,
      moved: false,
      pointerId: event.pointerId,
      startY: event.clientY,
      scrollTop: viewport.scrollTop
    };
    viewport.setPointerCapture(event.pointerId);
    setIsDragging(true);
  };

  const dragScroll = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    const state = dragState.current;
    if (!viewport || !state.active || state.pointerId !== event.pointerId) return;

    const deltaY = event.clientY - state.startY;
    if (Math.abs(deltaY) > 3) {
      state.moved = true;
      viewport.scrollTop = state.scrollTop - deltaY;
      event.preventDefault();
    }
  };

  const endDragScroll = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    const state = dragState.current;
    if (!viewport || !state.active || state.pointerId !== event.pointerId) return;

    viewport.releasePointerCapture(event.pointerId);
    dragState.current = { ...state, active: false };
    setIsDragging(false);
  };

  return (
    <div
      ref={viewportRef}
      className={`calendar-items ${isDragging ? 'calendar-items-dragging' : ''}`}
      onPointerDown={startDragScroll}
      onPointerMove={dragScroll}
      onPointerUp={endDragScroll}
      onPointerCancel={endDragScroll}
      onClickCapture={(event) => {
        if (!dragState.current.moved) return;
        event.preventDefault();
        event.stopPropagation();
        dragState.current.moved = false;
      }}
    >
      {children}
    </div>
  );
}

function CalendarItem({
  content,
  accountNames,
  scheduledJob,
  onOpen,
  onDragEnd,
  detailState
}: {
  content: Content;
  accountNames: string;
  scheduledJob?: PublishJob;
  onOpen: () => void;
  onDragEnd: () => void;
  detailState: {
    from: string;
    preserveListPosition: boolean;
    highlightId: string;
    calendarDateKey: string;
  };
}) {
  return (
    <article
      className="calendar-item calendar-item-draggable"
      draggable
      role="button"
      tabIndex={0}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
      onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen();
        }
      }}
      onDragStart={(event) => {
        event.stopPropagation();
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', content.id);
      }}
      onDragEnd={onDragEnd}
    >
      <div className="calendar-item-top">
        <GripVertical size={14} />
        <StatusBadge status={content.status} />
        {scheduledJob ? (
          <span className="badge badge-purple calendar-timed-badge">
            <Timer size={12} />
            定时发布
          </span>
        ) : null}
      </div>
      <strong>{content.title}</strong>
      <small>{accountNames}</small>
      <small>{scheduledJob?.platforms.length ? scheduledJob.platforms.join(' / ') : '普通排期'}</small>
      <small>{formatDateTime(content.plannedPublishAt)}</small>
      <Link
        className="calendar-detail-link"
        to={`/contents/${content.id}`}
        state={detailState}
        draggable={false}
        onClick={(event) => event.stopPropagation()}
      >
        详情 <ExternalLink size={12} />
      </Link>
    </article>
  );
}

function buildCalendar(cursor: Date) {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
  const mondayFirstOffset = (first.getDay() + 6) % 7;
  const cells: Array<Date | null> = Array.from({ length: mondayFirstOffset }, () => null);
  for (let day = 1; day <= last.getDate(); day += 1) {
    cells.push(new Date(cursor.getFullYear(), cursor.getMonth(), day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function parseDateKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return Number.isNaN(date.getTime()) ? null : date;
}

function mergeDateWithExistingTime(targetDate: Date, existingValue: string) {
  const source = existingValue ? new Date(existingValue) : new Date();
  const next = new Date(targetDate);
  const hasValidSource = !Number.isNaN(source.getTime());
  next.setHours(hasValidSource ? source.getHours() : 10, hasValidSource ? source.getMinutes() : 0, 0, 0);
  return next.toISOString();
}

function sortCalendarContents(a: Content, b: Content, sortBy: CalendarSort) {
  if (sortBy === 'timeDesc') return new Date(b.plannedPublishAt).getTime() - new Date(a.plannedPublishAt).getTime();
  if (sortBy === 'updatedDesc') return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  return new Date(a.plannedPublishAt).getTime() - new Date(b.plannedPublishAt).getTime();
}

function matchCalendarKind(content: Content, scheduledJob: PublishJob | undefined, kind: CalendarKindFilter) {
  if (kind === 'timed') return Boolean(scheduledJob);
  if (kind === 'normal') return !scheduledJob;
  if (kind === 'production') return ['todo', 'scripting', 'producing', 'reviewing', 'scheduled'].includes(content.status);
  if (kind === 'review') return content.status === 'to_review';
  if (kind === 'published') return ['published', 'tracking'].includes(content.status);
  return true;
}

function mergePublishJobs(primary: PublishJob[], secondary: PublishJob[]): PublishJob[] {
  const map = new Map<string, PublishJob>();
  [...secondary, ...primary].forEach((job) => {
    map.set(job.id, job);
  });
  return Array.from(map.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
