<?php

namespace App\Models;

use App\Enums\CurriculumVersionStatus;
use Database\Factories\CurriculumActivityFactory;
use DomainException;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['global_curriculum_id', 'stable_key', 'created_by'])]
class CurriculumActivity extends Model
{
    /** @use HasFactory<CurriculumActivityFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::updating(function (CurriculumActivity $activity): void {
            if ($activity->isDirty(['global_curriculum_id', 'stable_key']) && $activity->versions()->whereHas('curriculumVersion', fn ($query) => $query->whereIn('status', [CurriculumVersionStatus::Published->value, CurriculumVersionStatus::Retired->value]))->exists()) {
                throw new DomainException('Activity identity referenced by a published curriculum version is immutable.');
            }
        });
    }

    public function globalCurriculum(): BelongsTo
    {
        return $this->belongsTo(GlobalCurriculum::class);
    }

    public function versions(): HasMany
    {
        return $this->hasMany(CurriculumActivityVersion::class);
    }
}
