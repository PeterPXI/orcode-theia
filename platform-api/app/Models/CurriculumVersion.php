<?php

namespace App\Models;

use App\Enums\CurriculumVersionStatus;
use Database\Factories\CurriculumVersionFactory;
use DomainException;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['global_curriculum_id', 'version_label', 'title', 'subject', 'language', 'status', 'source_checksum', 'change_summary', 'created_by', 'reviewed_by', 'published_by', 'published_at'])]
class CurriculumVersion extends Model
{
    /** @use HasFactory<CurriculumVersionFactory> */
    use HasFactory;

    protected function casts(): array
    {
        return [
            'status' => CurriculumVersionStatus::class,
            'published_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::updating(function (CurriculumVersion $version): void {
            $originalStatus = $version->getOriginal('status');

            if (in_array($originalStatus, [CurriculumVersionStatus::Published->value, CurriculumVersionStatus::Retired->value], true)) {
                $dirty = array_keys($version->getDirty());

                if ($originalStatus === CurriculumVersionStatus::Published->value
                    && $dirty === ['status']
                    && $version->status === CurriculumVersionStatus::Retired) {
                    return;
                }

                throw new DomainException('Published curriculum versions are immutable. Create a new version instead.');
            }
        });

        static::deleting(function (CurriculumVersion $version): void {
            if (in_array($version->status, [CurriculumVersionStatus::Published, CurriculumVersionStatus::Retired], true)) {
                throw new DomainException('Published or retired curriculum versions cannot be deleted.');
            }
        });
    }

    public function globalCurriculum(): BelongsTo
    {
        return $this->belongsTo(GlobalCurriculum::class);
    }

    public function activityVersions(): HasMany
    {
        return $this->hasMany(CurriculumActivityVersion::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }

    public function adoptionRevisions(): HasMany
    {
        return $this->hasMany(CurriculumAdoptionRevision::class);
    }
}
