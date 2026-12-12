<?php

namespace App\Models;

use App\Enums\CurriculumActivityKind;
use App\Enums\CurriculumVersionStatus;
use Database\Factories\CurriculumActivityVersionFactory;
use DomainException;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['curriculum_version_id', 'curriculum_activity_id', 'parent_activity_id', 'kind', 'position', 'title', 'content'])]
class CurriculumActivityVersion extends Model
{
    /** @use HasFactory<CurriculumActivityVersionFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'kind' => CurriculumActivityKind::class,
            'content' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (CurriculumActivityVersion $activityVersion): void {
            $version = CurriculumVersion::query()->find($activityVersion->curriculum_version_id);

            if (in_array($version?->status, [CurriculumVersionStatus::Published, CurriculumVersionStatus::Retired], true)) {
                throw new DomainException('Activities in a published curriculum version are immutable.');
            }
        });

        static::deleting(function (CurriculumActivityVersion $activityVersion): void {
            if (in_array($activityVersion->curriculumVersion?->status, [CurriculumVersionStatus::Published, CurriculumVersionStatus::Retired], true)) {
                throw new DomainException('Activities in a published curriculum version cannot be deleted.');
            }
        });
    }

    public function curriculumVersion(): BelongsTo
    {
        return $this->belongsTo(CurriculumVersion::class);
    }

    public function activity(): BelongsTo
    {
        return $this->belongsTo(CurriculumActivity::class, 'curriculum_activity_id');
    }

    public function parentActivity(): BelongsTo
    {
        return $this->belongsTo(CurriculumActivity::class, 'parent_activity_id');
    }
}
